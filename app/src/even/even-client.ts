import {
  AudioInputSource,
  ImageRawDataUpdate,
  ImageRawDataUpdateResult,
  ImuReportPace,
  StartUpPageCreateResult,
  TextContainerUpgrade,
  type EvenAppBridge,
  type EvenHubEvent,
  waitForEvenAppBridge
} from "@evenrealities/even_hub_sdk";
import { coercePcm16LeBuffer } from "../audio/pcm";
import type { RawImuVector } from "../imu/imu-types";
import type { DirectionSceneDescriptor } from "../visual/direction-scene";
import { createDirectionSceneAsset } from "../visual/pixel-direction-renderer";
import { directionSceneSignature } from "../visual/scene-signature";
import { VISUAL_UPDATE_INTERVAL_MS } from "../visual/visual-update-policy";
import {
  DIRECTION_CONTAINER_ID,
  DIRECTION_CONTAINER_NAME,
  MAIN_CONTAINER_ID,
  MAIN_CONTAINER_NAME,
  createEchoCompassStartupPage
} from "./g2-layout";

export type PcmChunkHandler = (chunk: Uint8Array) => void;
export type RawInputHandler = (event: unknown) => void;
export type RawImuHandler = (data: RawImuVector) => void;

export interface MicrophoneStartResult {
  readonly started: boolean;
  readonly message: string;
}

export interface EvenClientInitResult {
  readonly bridgeAvailable: boolean;
  readonly message: string;
}

export interface EvenClient {
  readonly mode: "g2-bridge" | "simulator";
  readonly projectName: "EchoCompass";
  readonly bridgeAvailable: boolean;
  initialize(): Promise<EvenClientInitResult>;
  startMicrophone(handler: PcmChunkHandler): Promise<MicrophoneStartResult>;
  stopMicrophone(): Promise<void>;
  startImu(handler: RawImuHandler): Promise<boolean>;
  stopImu(): Promise<void>;
  sendDisplayText(text: string): void;
  sendDisplayVisual(scene: DirectionSceneDescriptor): void;
  onInput(handler: RawInputHandler): () => void;
  shutdown(): Promise<void>;
}

export const ECHO_COMPASS_STARTUP_TEXT = [
  "EchoCompass",
  "Starting microphone...",
  "Tap: guided scan",
  "Up: profile",
  "Down: sensitivity",
  "Double: exit"
].join("\n");

const DISPLAY_UPDATE_INTERVAL_MS = 250;
const BRIDGE_WAIT_TIMEOUT_MS = 2500;
const MAX_VISUAL_FAILURES = 3;

export interface SerializedImageQueueOptions<T> {
  readonly signature: (value: T) => string;
  readonly send: (value: T) => Promise<boolean>;
  readonly minIntervalMs?: number;
  readonly maxFailures?: number;
  readonly now?: () => number;
  readonly onDisabled?: () => void;
}

/** Serializes BLE image writes and retains only the newest obsolete frame. */
export class SerializedImageQueue<T> {
  private pending: T | null = null;
  private inFlight = false;
  private inFlightSignature = "";
  private lastSuccessfulSignature = "";
  private lastAttemptAt = 0;
  private attempted = false;
  private failures = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private generation = 0;
  private disabled = false;

  constructor(private readonly options: SerializedImageQueueOptions<T>) {}

  get isDisabled(): boolean {
    return this.disabled;
  }

  enqueue(value: T): void {
    if (this.disabled) return;
    const signature = this.options.signature(value);
    const pendingSignature = this.pending ? this.options.signature(this.pending) : "";
    if (
      signature === this.lastSuccessfulSignature ||
      signature === this.inFlightSignature ||
      signature === pendingSignature
    ) {
      return;
    }
    this.pending = value;
    this.schedule();
  }

  clear(): void {
    this.generation += 1;
    this.pending = null;
    this.inFlightSignature = "";
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  private schedule(): void {
    if (!this.pending || this.inFlight || this.disabled) return;
    const minInterval = this.options.minIntervalMs ?? VISUAL_UPDATE_INTERVAL_MS;
    const elapsed = (this.options.now?.() ?? Date.now()) - this.lastAttemptAt;
    if (!this.attempted || elapsed >= minInterval) {
      void this.flush();
      return;
    }
    if (!this.timer) {
      this.timer = setTimeout(() => {
        this.timer = null;
        void this.flush();
      }, Math.max(0, minInterval - elapsed));
    }
  }

  private async flush(): Promise<void> {
    if (!this.pending || this.inFlight || this.disabled) return;
    const minInterval = this.options.minIntervalMs ?? VISUAL_UPDATE_INTERVAL_MS;
    const now = this.options.now?.() ?? Date.now();
    const elapsed = now - this.lastAttemptAt;
    if (this.attempted && elapsed < minInterval) {
      this.schedule();
      return;
    }

    const value = this.pending;
    const signature = this.options.signature(value);
    const generation = this.generation;
    this.pending = null;
    this.inFlight = true;
    this.inFlightSignature = signature;
    this.attempted = true;
    this.lastAttemptAt = now;
    try {
      const succeeded = await this.options.send(value);
      if (generation !== this.generation) return;
      if (succeeded) {
        this.lastSuccessfulSignature = signature;
        this.failures = 0;
      } else {
        this.failures += 1;
        if (this.failures >= (this.options.maxFailures ?? MAX_VISUAL_FAILURES)) {
          this.disabled = true;
          this.pending = null;
          this.options.onDisabled?.();
        }
      }
    } finally {
      if (generation === this.generation) {
        this.inFlight = false;
        this.inFlightSignature = "";
        this.schedule();
      }
    }
  }
}

export function createEvenClient(): EvenClient {
  return new SdkEvenClient();
}

export class SdkEvenClient implements EvenClient {
  private bridge: EvenAppBridge | null = null;
  private initPromise: Promise<EvenClientInitResult> | null = null;
  private hubEventUnsubscribe: (() => void) | null = null;
  private inputHandler: RawInputHandler | null = null;
  private audioHandler: PcmChunkHandler | null = null;
  private imuHandler: RawImuHandler | null = null;
  private lastDisplayText = "";
  private pendingDisplayText: string | null = null;
  private lastDisplaySentAt = 0;
  private displayTimer: ReturnType<typeof setTimeout> | null = null;
  private displayUpdateInFlight = false;
  private microphoneStarted = false;
  private imuStarted = false;
  private microphoneStartPromise: Promise<MicrophoneStartResult> | null = null;
  private imuStartPromise: Promise<boolean> | null = null;
  private microphoneOperationVersion = 0;
  private microphoneStartVersion = 0;
  private imuOperationVersion = 0;
  private imuStartVersion = 0;
  private imageWarningLogged = false;
  private readonly imageQueue: SerializedImageQueue<DirectionSceneDescriptor>;

  constructor() {
    this.imageQueue = new SerializedImageQueue({
      signature: directionSceneSignature,
      minIntervalMs: VISUAL_UPDATE_INTERVAL_MS,
      maxFailures: MAX_VISUAL_FAILURES,
      send: (scene) => this.sendImageToBridge(scene),
      onDisabled: () => this.warnVisualOnce("Visual updates disabled; text-only mode remains active.")
    });
  }

  get mode(): "g2-bridge" | "simulator" {
    return this.bridge ? "g2-bridge" : "simulator";
  }

  get projectName(): "EchoCompass" {
    return "EchoCompass";
  }

  get bridgeAvailable(): boolean {
    return this.bridge !== null;
  }

  initialize(): Promise<EvenClientInitResult> {
    if (this.bridge) return Promise.resolve({ bridgeAvailable: true, message: "G2 bridge available" });
    if (!this.initPromise) this.initPromise = this.initializeBridge();
    return this.initPromise;
  }

  async startMicrophone(handler: PcmChunkHandler): Promise<MicrophoneStartResult> {
    this.audioHandler = handler;
    if (this.microphoneStarted) return { started: true, message: "G2 microphone already running" };
    if (this.microphoneStartPromise) {
      if (this.microphoneStartVersion === this.microphoneOperationVersion) return this.microphoneStartPromise;
      await this.microphoneStartPromise;
      if (this.audioHandler !== handler) return { started: false, message: "Microphone startup cancelled" };
    }
    const operationVersion = ++this.microphoneOperationVersion;
    this.microphoneStartVersion = operationVersion;
    const promise = this.startMicrophoneOnce(operationVersion);
    this.microphoneStartPromise = promise;
    try {
      return await promise;
    } finally {
      if (this.microphoneStartPromise === promise) this.microphoneStartPromise = null;
    }
  }

  async stopMicrophone(): Promise<void> {
    this.microphoneOperationVersion += 1;
    this.audioHandler = null;
    if (!this.microphoneStarted && !this.microphoneStartPromise) return;
    this.microphoneStarted = false;
    if (!this.bridge) return;
    try {
      await this.bridge.audioControl(false);
    } catch (error) {
      console.warn("EchoCompass microphone stop failed.", error);
    }
  }

  async startImu(handler: RawImuHandler): Promise<boolean> {
    this.imuHandler = handler;
    if (this.imuStarted) return true;
    if (this.imuStartPromise) {
      if (this.imuStartVersion === this.imuOperationVersion) return this.imuStartPromise;
      await this.imuStartPromise;
      if (this.imuHandler !== handler) return false;
    }
    const operationVersion = ++this.imuOperationVersion;
    this.imuStartVersion = operationVersion;
    const promise = this.startImuOnce(operationVersion);
    this.imuStartPromise = promise;
    try {
      return await promise;
    } finally {
      if (this.imuStartPromise === promise) this.imuStartPromise = null;
    }
  }

  async stopImu(): Promise<void> {
    this.imuOperationVersion += 1;
    this.imuHandler = null;
    if (!this.imuStarted && !this.imuStartPromise) return;
    this.imuStarted = false;
    if (!this.bridge) return;
    try {
      await this.bridge.imuControl(false);
    } catch (error) {
      console.warn("EchoCompass IMU stop failed.", error);
    }
  }

  sendDisplayText(text: string): void {
    if (!this.bridge) return;
    const compactText = compactDisplayText(text);
    if (compactText === this.lastDisplayText) return;
    this.pendingDisplayText = compactText;
    this.scheduleDisplayUpdate();
  }

  sendDisplayVisual(scene: DirectionSceneDescriptor): void {
    if (!this.bridge) return;
    this.imageQueue.enqueue(scene);
  }

  onInput(handler: RawInputHandler): () => void {
    this.inputHandler = handler;
    this.ensureHubEventSubscription();
    return (): void => {
      if (this.inputHandler === handler) this.inputHandler = null;
    };
  }

  async shutdown(): Promise<void> {
    await this.stopMicrophone();
    await this.stopImu();
    this.pendingDisplayText = null;
    this.imageQueue.clear();
    if (this.displayTimer) {
      clearTimeout(this.displayTimer);
      this.displayTimer = null;
    }
    if (this.bridge) {
      try {
        await this.bridge.shutDownPageContainer(MAIN_CONTAINER_ID);
      } catch (error) {
        console.warn("EchoCompass shutdown request failed.", error);
      }
    }
    this.hubEventUnsubscribe?.();
    this.hubEventUnsubscribe = null;
    this.inputHandler = null;
    this.bridge = null;
    this.initPromise = null;
  }

  private async startMicrophoneOnce(operationVersion: number): Promise<MicrophoneStartResult> {
    const initResult = await this.initialize();
    if (operationVersion !== this.microphoneOperationVersion || !this.audioHandler) {
      return { started: false, message: "Microphone startup cancelled" };
    }
    if (!initResult.bridgeAvailable || !this.bridge) {
      return { started: false, message: "Even Hub bridge unavailable" };
    }
    this.ensureHubEventSubscription();
    try {
      const started = await this.bridge.audioControl(true, AudioInputSource.Glasses);
      if (operationVersion !== this.microphoneOperationVersion || !this.audioHandler) {
        if (started) await this.bridge.audioControl(false);
        return { started: false, message: "Microphone startup cancelled" };
      }
      if (!started) {
        this.audioHandler = null;
        this.sendDisplayText("EchoCompass\nMicrophone unavailable\nCheck permission\nDouble: exit");
        return { started: false, message: "Microphone unavailable. Check permissions." };
      }
      this.microphoneStarted = true;
      return { started: true, message: "G2 microphone stream started" };
    } catch (error) {
      if (operationVersion === this.microphoneOperationVersion) this.audioHandler = null;
      console.warn("EchoCompass microphone startup failed.", error);
      this.sendDisplayText("EchoCompass\nMicrophone unavailable\nCheck permission\nDouble: exit");
      return { started: false, message: "Microphone unavailable. Check permissions." };
    }
  }

  private async startImuOnce(operationVersion: number): Promise<boolean> {
    const initResult = await this.initialize();
    if (
      operationVersion !== this.imuOperationVersion ||
      !this.imuHandler ||
      !initResult.bridgeAvailable ||
      !this.bridge
    ) return false;
    this.ensureHubEventSubscription();
    try {
      const started = await this.bridge.imuControl(true, ImuReportPace.P200);
      if (operationVersion !== this.imuOperationVersion || !this.imuHandler) {
        if (started) await this.bridge.imuControl(false);
        return false;
      }
      this.imuStarted = started;
      return started;
    } catch (error) {
      console.warn("EchoCompass IMU startup failed.", error);
      if (operationVersion === this.imuOperationVersion) this.imuHandler = null;
      return false;
    }
  }

  private async initializeBridge(): Promise<EvenClientInitResult> {
    if (typeof window === "undefined") {
      return { bridgeAvailable: false, message: "Browser runtime unavailable" };
    }
    try {
      const bridge = await waitForBridgeWithTimeout(BRIDGE_WAIT_TIMEOUT_MS);
      const created = await bridge.createStartUpPageContainer(
        createEchoCompassStartupPage(compactDisplayText(ECHO_COMPASS_STARTUP_TEXT))
      );
      if (created !== StartUpPageCreateResult.success) {
        return { bridgeAvailable: false, message: `G2 startup container was not accepted (${created})` };
      }
      this.bridge = bridge;
      this.lastDisplayText = compactDisplayText(ECHO_COMPASS_STARTUP_TEXT);
      this.lastDisplaySentAt = Date.now();
      this.ensureHubEventSubscription();
      return { bridgeAvailable: true, message: "G2 bridge ready (text + direction image)" };
    } catch (error) {
      console.info("EchoCompass running without the Even Hub bridge.", error);
      this.bridge = null;
      this.initPromise = null;
      return { bridgeAvailable: false, message: "Simulator / browser mode" };
    }
  }

  private ensureHubEventSubscription(): void {
    if (!this.bridge || this.hubEventUnsubscribe) return;
    this.hubEventUnsubscribe = this.bridge.onEvenHubEvent((event) => this.handleEvenHubEvent(event));
  }

  private handleEvenHubEvent(event: EvenHubEvent): void {
    if (event.audioEvent?.audioPcm && this.audioHandler) {
      const pcm = coercePcm16LeBuffer(event.audioEvent.audioPcm);
      if (pcm) this.audioHandler(pcm);
    }
    if (event.sysEvent?.imuData && this.imuHandler) {
      this.imuHandler({
        x: event.sysEvent.imuData.x,
        y: event.sysEvent.imuData.y,
        z: event.sysEvent.imuData.z
      });
    }
    this.inputHandler?.(event);
  }

  private scheduleDisplayUpdate(): void {
    if (!this.pendingDisplayText || !this.bridge) return;
    const elapsed = Date.now() - this.lastDisplaySentAt;
    if (elapsed >= DISPLAY_UPDATE_INTERVAL_MS) {
      void this.flushDisplayUpdate();
      return;
    }
    if (!this.displayTimer) {
      this.displayTimer = setTimeout(() => {
        this.displayTimer = null;
        void this.flushDisplayUpdate();
      }, DISPLAY_UPDATE_INTERVAL_MS - elapsed);
    }
  }

  private async flushDisplayUpdate(): Promise<void> {
    if (!this.bridge || !this.pendingDisplayText || this.displayUpdateInFlight) return;
    const text = this.pendingDisplayText;
    this.pendingDisplayText = null;
    this.displayUpdateInFlight = true;
    try {
      const updated = await this.bridge.textContainerUpgrade(new TextContainerUpgrade({
        containerID: MAIN_CONTAINER_ID,
        containerName: MAIN_CONTAINER_NAME,
        contentOffset: 0,
        contentLength: text.length,
        content: text
      }));
      if (updated) {
        this.lastDisplayText = text;
        this.lastDisplaySentAt = Date.now();
      }
    } catch (error) {
      console.warn("EchoCompass text update failed.", error);
    } finally {
      this.displayUpdateInFlight = false;
      if (this.pendingDisplayText) this.scheduleDisplayUpdate();
    }
  }

  private async sendImageToBridge(scene: DirectionSceneDescriptor): Promise<boolean> {
    if (!this.bridge) return false;
    const asset = createDirectionSceneAsset(scene);
    if (!asset) {
      this.warnVisualOnce("Canvas unavailable; using text-only display.");
      return false;
    }
    try {
      const result = await this.bridge.updateImageRawData(new ImageRawDataUpdate({
        containerID: DIRECTION_CONTAINER_ID,
        containerName: DIRECTION_CONTAINER_NAME,
        imageData: asset.bytes
      }));
      if (result !== ImageRawDataUpdateResult.success) {
        this.warnVisualOnce(`Image update was not accepted (${result}); text remains active.`);
        return false;
      }
      return true;
    } catch {
      this.warnVisualOnce("Image update failed; text remains active.");
      return false;
    }
  }

  private warnVisualOnce(message: string): void {
    if (this.imageWarningLogged) return;
    this.imageWarningLogged = true;
    if (import.meta.env.DEV) console.warn(`EchoCompass: ${message}`);
  }
}

async function waitForBridgeWithTimeout(timeoutMs: number): Promise<EvenAppBridge> {
  return await Promise.race([
    waitForEvenAppBridge(),
    new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error("Even Hub bridge wait timed out")), timeoutMs);
    })
  ]);
}

export function compactDisplayText(text: string): string {
  return text
    .split("\n")
    // The relative-radar text uses intentional indentation. Preserve it while
    // still removing invisible trailing noise and enforcing SDK-safe length.
    .map((line) => line.trimEnd().slice(0, 38))
    .filter(Boolean)
    .slice(0, 6)
    .join("\n");
}
