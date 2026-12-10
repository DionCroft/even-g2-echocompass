import type { AudioAnalysis, AudioSource } from "../audio/audio-service";
import { cycleSoundProfile, type SoundProfile } from "../audio/filter-profiles";
import { NoiseFloorEstimator } from "../audio/noise-floor";
import { renderCompassDisplay } from "../even/display";
import type { ImuReading } from "../imu/imu-service";
import { SweepHandshake } from "../imu/sweep-handshake";
import type { ImuAxis, ImuAxisCalibration } from "../imu/imu-types";
import { clamp01 } from "../utils/clamp";
import {
  createInitialEchoCompassState,
  sensitivityModes,
  type CompassMode,
  type EchoCompassState,
  type ImuStatus,
  type InitialEchoCompassOptions,
  type MicrophoneStatus,
  type ScanMethod,
  type SensitivityMode
} from "./compass-state";
import { ScanSession } from "./scan-session";
import { createInitialScanEvidenceState } from "./scan-evidence";
import { createSweepVisualState } from "./sweep-visual-state";

const NOTICE_DURATION_MS = 1200;
const LEFT_REACHED_ACK_MS = 300;

export class CompassEngine {
  private state: EchoCompassState;
  private readonly noiseFloor = new NoiseFloorEstimator(1500);
  private scanSession: ScanSession | null = null;
  private handshake: SweepHandshake | null = null;
  private latestImu: ImuReading | null = null;
  private noticeExpiresAt = 0;
  private leftReachedAt: number | null = null;

  constructor(options: InitialEchoCompassOptions = {}) {
    this.state = createInitialEchoCompassState(options);
    this.refreshPreview();
  }

  getState(): EchoCompassState {
    return this.state;
  }

  setBridgeAvailable(bridgeAvailable: boolean): void {
    this.state = {
      ...this.state,
      bridgeAvailable,
      bridgeStatus: bridgeAvailable ? "Available" : "Unavailable",
      mode: bridgeAvailable ? "g2" : this.state.mode,
      phase: bridgeAvailable ? this.state.phase : "ready",
      statusMessage: bridgeAvailable ? "G2 bridge ready." : "Simulator / browser mode."
    };
    this.refreshPreview();
  }

  setMode(mode: CompassMode): void {
    this.state = { ...this.state, mode };
    this.refreshPreview();
  }

  setStatusMessage(statusMessage: string): void {
    this.state = { ...this.state, statusMessage };
  }

  beginMicrophoneStartup(): void {
    this.state = { ...this.state, phase: "starting-microphone", statusMessage: "Starting microphone." };
    this.refreshPreview();
  }

  microphoneStarted(
    audioSource: AudioSource,
    microphoneStatus: MicrophoneStatus = "Listening",
    now = Date.now()
  ): void {
    this.noiseFloor.startCalibration(now);
    this.state = {
      ...this.state,
      phase: "calibrating-noise",
      microphoneStatus,
      audioSource,
      listening: true,
      statusMessage: "Calibrating ambient room level."
    };
    this.refreshPreview();
  }

  microphoneUnavailable(message = "Microphone unavailable. Check permissions."): void {
    this.cancelScan();
    this.state = {
      ...this.state,
      phase: "microphone-unavailable",
      microphoneStatus: "Unavailable",
      audioSource: "unavailable",
      listening: false,
      statusMessage: message
    };
    this.refreshPreview();
  }

  setMicrophoneStatus(microphoneStatus: MicrophoneStatus, audioSource: AudioSource = this.state.audioSource): void {
    if (microphoneStatus === "Unavailable") {
      this.microphoneUnavailable();
      return;
    }
    this.state = {
      ...this.state,
      microphoneStatus,
      audioSource,
      listening: microphoneStatus === "Listening" || microphoneStatus === "Browser dev" || microphoneStatus === "Simulated"
    };
    this.refreshPreview();
  }

  setImuStatus(imuStatus: ImuStatus): void {
    this.state = { ...this.state, imuStatus };
    this.refreshPreview();
  }

  setCalibration(calibration: ImuAxisCalibration | null): void {
    this.state = {
      ...this.state,
      imu: {
        ...this.state.imu,
        calibrated: Boolean(calibration),
        calibration
      },
      scan: {
        ...this.state.scan,
        method: calibration ? "calibrated-axis" : "timed-sweep"
      }
    };
    this.refreshPreview();
  }

  setProfile(profile: SoundProfile, now = Date.now()): void {
    this.showNotice(`Profile: ${profile}`, now);
    this.state = { ...this.state, profile };
    this.refreshPreview();
  }

  cycleProfile(delta: 1 | -1 = 1, now = Date.now()): SoundProfile {
    const profile = cycleSoundProfile(this.state.profile, delta);
    this.setProfile(profile, now);
    return profile;
  }

  setSensitivity(sensitivity: SensitivityMode, now = Date.now()): void {
    this.showNotice(`Sensitivity: ${sensitivity}`, now);
    this.state = { ...this.state, sensitivity };
    this.refreshPreview();
  }

  cycleSensitivity(delta: 1 | -1 = 1, now = Date.now()): SensitivityMode {
    const current = sensitivityModes.indexOf(this.state.sensitivity);
    const next = sensitivityModes[(current + delta + sensitivityModes.length) % sensitivityModes.length];
    this.setSensitivity(next, now);
    return next;
  }

  processAudioAnalysis(analysis: AudioAnalysis): void {
    const profile = this.state.profile;
    if (this.state.phase === "calibrating-noise" && analysis.spectrumUpdated) {
      if (this.noiseFloor.addCalibrationSample(analysis.profileEnergies, analysis.timestamp)) {
        this.toReady("Room calibration complete.");
      }
    } else if (analysis.spectrumUpdated && this.state.phase !== "scanning") {
      this.noiseFloor.adapt(analysis.profileEnergies);
    }

    const baseline = this.noiseFloor.baselineFor(profile);
    const signalAboveFloorDb = this.noiseFloor.signalAboveFloorDb(profile, analysis.selectedProfileDbfs);
    const relativeLevelPercent = this.noiseFloor.relativeLevelPercent(profile, analysis.selectedProfileDbfs);
    const handshakeSnapshot = this.handshake?.snapshot(analysis.timestamp) ?? null;
    const temporaryProgress = handshakeSnapshot?.sweepProgress ?? null;
    const scanAxis = this.activeScanAxis(handshakeSnapshot?.candidateAxis ?? null);
    const imuPosition = scanAxis && this.latestImu ? this.latestImu[scanAxis] : null;

    if (this.scanSession) {
      this.scanSession.addAnalysis(analysis, {
        relativeLevelPercent,
        signalAboveNoiseDb: signalAboveFloorDb,
        calibratedProgress: temporaryProgress ?? this.latestImu?.calibratedProgress ?? null,
        motion: this.latestImu?.motion ?? null,
        imuAxis: scanAxis,
        imuPosition
      });
    }

    const scanElapsed = this.scanSession?.elapsedMs(analysis.timestamp) ?? this.state.scan.elapsedMs;
    const visual = this.scanSession
      ? this.scanSession.getVisualSnapshot(this.guidanceVisualChanges())
      : this.state.visual;
    this.state = {
      ...this.state,
      live: {
        rms: analysis.rms,
        dbfs: analysis.dbfs,
        overallLevelPercent: analysis.levelPercent,
        relativeLevelPercent,
        selectedProfileDbfs: analysis.selectedProfileDbfs,
        noiseFloorDbfs: baseline,
        signalAboveFloorDb,
        peak: analysis.peak,
        clipped: analysis.clipped,
        clipRatio: analysis.clipRatio,
        dominantFrequency: analysis.dominantFrequency,
        band: analysis.band,
        noiseState: analysis.noiseState,
        updatedAt: analysis.timestamp
      },
      visual,
      scan: this.scanSession
        ? {
            ...this.state.scan,
            elapsedMs: scanElapsed,
            progress: clamp01(scanElapsed / this.scanSession.durationMs),
            sampleCount: this.scanSession.sampleCount,
            rejectedSampleCount: this.scanSession.rejectedCount,
            evidence: this.scanSession.evidenceState
          }
        : this.state.scan
    };

    if (this.scanSession?.isComplete(analysis.timestamp)) {
      this.finishScan(analysis.timestamp, false);
      return;
    }
    this.refreshPreview();
  }

  updateImu(reading: ImuReading): void {
    this.latestImu = reading;
    this.state = {
      ...this.state,
      imuStatus: "Available",
      imu: {
        ...this.state.imu,
        raw: { x: reading.x, y: reading.y, z: reading.z },
        motion: reading.motion,
        calibratedProgress: reading.calibratedProgress
      }
    };

    if (this.handshake && this.state.phase === "orienting-left") {
      const handshake = this.handshake.updateOrientation(reading, reading.motion);
      this.applyHandshakeState(handshake);
      if (handshake.leftReached) {
        this.leftReachedAt = reading.timestamp;
        this.state = {
          ...this.state,
          phase: "left-reached",
          statusMessage: "Left position ready."
        };
      } else if (handshake.movementDetected) {
        this.state = { ...this.state, statusMessage: "Movement detected. Keep turning left." };
      } else if (handshake.timedFallbackAvailable) {
        this.state = {
          ...this.state,
          statusMessage: "No movement detected. Turn farther left or tap for timed scan."
        };
      }
    } else if (this.handshake && this.state.phase === "holding-left") {
      const handshake = this.handshake.updateHold(reading, reading.motion);
      this.applyHandshakeState(handshake);
      if (!handshake.leftReached) {
        this.leftReachedAt = null;
        this.state = {
          ...this.state,
          phase: "orienting-left",
          statusMessage: "Position moved. Keep turning left."
        };
      } else if (handshake.stableAtLeft) {
        this.beginScan(reading.timestamp, false);
        return;
      }
    } else if (this.handshake && this.state.phase === "scanning") {
      const handshake = this.handshake.updateRightSweep(reading, reading.motion);
      this.applyHandshakeState(handshake, true);
      if (handshake.reverseMovementDetected) {
        this.state = { ...this.state, statusMessage: "Right sweep detected." };
      } else if (handshake.wrongWayDetected) {
        this.state = { ...this.state, statusMessage: "Turn the other way: right." };
      }
    }
    this.refreshPreview();
  }

  handleSinglePress(now = Date.now()): void {
    switch (this.state.phase) {
      case "ready":
      case "result":
      case "no-clear-direction":
        this.startGuidedScan(now);
        break;
      case "orienting-left":
        this.beginScan(now, true);
        break;
      case "left-reached":
      case "holding-left":
        this.cancelScan("Guided scan cancelled.");
        break;
      case "scanning":
        this.finishScan(now, true);
        break;
      default:
        break;
    }
  }

  startGuidedScan(now = Date.now()): void {
    this.cancelScan();
    this.handshake = new SweepHandshake(now);
    this.leftReachedAt = null;
    this.state = {
      ...this.state,
      phase: "orienting-left",
      lastScanResult: null,
      handshake: this.handshake.snapshot(now),
      visual: createSweepVisualState(),
      scan: {
        ...this.state.scan,
        startedAt: null,
        elapsedMs: 0,
        progress: 0,
        sampleCount: 0,
        rejectedSampleCount: 0,
        method: "timed-sweep",
        evidence: createInitialScanEvidenceState()
      },
      statusMessage: this.state.imuStatus === "Available"
        ? "Collecting baseline. Turn left."
        : "IMU unavailable. Starting timed sweep."
    };
    if (this.state.imuStatus !== "Available") {
      this.beginScan(now, true);
      return;
    }
    this.refreshPreview();
  }

  /** Kept as a source-compatible alias for integrations built against 0.2.0. */
  startPreparation(now = Date.now()): void {
    this.startGuidedScan(now);
  }

  finishScan(now = Date.now(), finishedEarly = true): void {
    if (!this.scanSession) {
      return;
    }
    const visual = this.scanSession.getVisualSnapshot(this.guidanceVisualChanges());
    const evidence = this.scanSession.evidenceState;
    const result = this.scanSession.finish(now, finishedEarly);
    this.scanSession = null;
    this.handshake = null;
    this.leftReachedAt = null;
    this.noiseFloor.setFrozen(false);
    this.state = {
      ...this.state,
      phase: result.direction === "No clear direction" ? "no-clear-direction" : "result",
      handshake: null,
      lastScanResult: result,
      visual,
      scan: {
        ...this.state.scan,
        startedAt: null,
        elapsedMs: Math.min(this.state.scan.durationMs, Math.max(0, now - (this.state.scan.startedAt ?? now))),
        progress: Math.min(1, result.completeness),
        sampleCount: result.validSampleCount,
        rejectedSampleCount: result.rejectedSampleCount,
        method: result.method,
        evidence
      },
      statusMessage: result.direction === "No clear direction"
        ? result.reason ?? "No clear direction."
        : `Approximate loudest point: ${result.direction}.`
    };
    this.refreshPreview();
  }

  resetScan(): void {
    this.cancelScan("Ready for a new scan.");
  }

  tick(now = Date.now()): void {
    if (this.temporaryNoticeExpired(now)) {
      this.state = { ...this.state, temporaryNotice: null };
    }
    if (this.state.phase === "calibrating-noise" && this.noiseFloor.ensureCalibrationComplete(now)) {
      this.toReady("Room calibration complete with safe fallback.");
      return;
    }
    if (
      this.state.phase === "left-reached" &&
      this.leftReachedAt !== null &&
      now - this.leftReachedAt >= LEFT_REACHED_ACK_MS &&
      this.handshake
    ) {
      this.handshake.beginHold(now);
      const snapshot = this.handshake.snapshot(now);
      this.applyHandshakeState(snapshot);
      this.state = { ...this.state, phase: "holding-left", statusMessage: "Hold left and stay still." };
      this.refreshPreview();
      return;
    }
    if (this.state.phase === "orienting-left" && this.handshake) {
      const snapshot = this.handshake.snapshot(now);
      this.applyHandshakeState(snapshot);
      if (snapshot.timedFallbackAvailable) {
        this.state = {
          ...this.state,
          statusMessage: "No movement detected. Turn farther left or tap for timed scan."
        };
      }
    }
    if (this.scanSession?.isComplete(now)) {
      this.finishScan(now, false);
      return;
    }
    if (this.scanSession) {
      const elapsedMs = this.scanSession.elapsedMs(now);
      this.state = {
        ...this.state,
        visual: this.scanSession.getVisualSnapshot(this.guidanceVisualChanges()),
        scan: {
          ...this.state.scan,
          elapsedMs,
          progress: clamp01(elapsedMs / this.scanSession.durationMs),
          sampleCount: this.scanSession.sampleCount,
          rejectedSampleCount: this.scanSession.rejectedCount,
          evidence: this.scanSession.evidenceState
        }
      };
    }
    this.refreshPreview();
  }

  suspend(): void {
    this.cancelScan();
    this.state = { ...this.state, phase: "suspended", statusMessage: "App suspended; scan cancelled." };
    this.refreshPreview();
  }

  beginResume(): void {
    this.cancelScan();
    this.state = { ...this.state, phase: "resuming", statusMessage: "Resuming microphone and IMU." };
    this.refreshPreview();
  }

  completeResume(now = Date.now()): void {
    if (this.state.listening) {
      this.noiseFloor.startCalibration(now);
      this.state = { ...this.state, phase: "calibrating-noise", statusMessage: "Recalibrating room." };
    } else {
      this.toReady("Ready after resume.");
      return;
    }
    this.refreshPreview();
  }

  requestExit(): void {
    this.cancelScan();
    this.state = { ...this.state, phase: "exit-requested", statusMessage: "Opening system exit confirmation." };
    this.refreshPreview();
  }

  setError(message: string): void {
    this.cancelScan();
    this.state = { ...this.state, phase: "error", statusMessage: message };
    this.refreshPreview();
  }

  private beginScan(now: number, forceTimed: boolean): void {
    const temporaryAxisReady = !forceTimed && Boolean(this.handshake?.isUsable);
    const method: ScanMethod = temporaryAxisReady
      ? "temporary-axis"
      : !forceTimed && this.state.imu.calibrated
        ? "calibrated-axis"
        : "timed-sweep";
    if (temporaryAxisReady) {
      this.handshake?.beginRightSweep();
    } else if (forceTimed) {
      this.handshake = null;
    }
    this.scanSession = new ScanSession({
      startedAt: now,
      durationMs: this.state.scan.durationMs,
      sensitivity: this.state.sensitivity,
      profile: this.state.profile,
      method
    });
    this.noiseFloor.setFrozen(true);
    this.state = {
      ...this.state,
      phase: "scanning",
      handshake: this.handshake?.snapshot(now) ?? null,
      visual: createSweepVisualState(this.guidanceVisualChanges()),
      scan: {
        ...this.state.scan,
        startedAt: now,
        elapsedMs: 0,
        progress: 0,
        sampleCount: 0,
        rejectedSampleCount: 0,
        method,
        evidence: createInitialScanEvidenceState()
      },
      statusMessage: method === "temporary-axis" ? "Turn slowly right." : "Timed sweep active. Turn right."
    };
    this.refreshPreview();
  }

  private cancelScan(message?: string): void {
    this.scanSession = null;
    this.handshake = null;
    this.leftReachedAt = null;
    this.noiseFloor.setFrozen(false);
    this.state = {
      ...this.state,
      handshake: null,
      visual: createSweepVisualState(),
      lastScanResult: null,
      scan: {
        ...this.state.scan,
        startedAt: null,
        elapsedMs: 0,
        progress: 0,
        sampleCount: 0,
        rejectedSampleCount: 0,
        evidence: createInitialScanEvidenceState()
      }
    };
    if (message) {
      this.state = { ...this.state, phase: "ready", statusMessage: message };
      this.refreshPreview();
    }
  }

  private applyHandshakeState(
    handshake: ReturnType<SweepHandshake["snapshot"]>,
    preserveBins = false
  ): void {
    const visualChanges = {
      orientationProgress: handshake.turnProgress,
      holdProgress: handshake.holdProgress,
      movementAcknowledged: handshake.movementDetected,
      leftReached: handshake.leftReached,
      reverseMovementDetected: handshake.reverseMovementDetected,
      wrongWayDetected: handshake.wrongWayDetected,
      currentBinIndex: handshake.sweepProgress === null
        ? this.state.visual.currentBinIndex
        : Math.min(8, Math.floor(handshake.sweepProgress * 9))
    };
    this.state = {
      ...this.state,
      handshake,
      visual: preserveBins && this.scanSession
        ? this.scanSession.getVisualSnapshot(visualChanges)
        : createSweepVisualState({ ...this.state.visual, ...visualChanges })
    };
  }

  private guidanceVisualChanges() {
    const handshake = this.handshake?.snapshot();
    return handshake
      ? {
          orientationProgress: handshake.turnProgress,
          holdProgress: handshake.holdProgress,
          movementAcknowledged: handshake.movementDetected,
          leftReached: handshake.leftReached,
          reverseMovementDetected: handshake.reverseMovementDetected,
          wrongWayDetected: handshake.wrongWayDetected
        }
      : {};
  }

  private activeScanAxis(temporaryAxis: ImuAxis | null): ImuAxis | null {
    if (!this.scanSession) {
      return null;
    }
    if (this.state.scan.method === "temporary-axis") {
      return temporaryAxis ?? this.state.handshake?.candidateAxis ?? null;
    }
    return this.state.scan.method === "calibrated-axis"
      ? this.state.imu.calibration?.axis ?? null
      : null;
  }

  private toReady(statusMessage: string): void {
    this.state = { ...this.state, phase: "ready", statusMessage };
    this.refreshPreview();
  }

  private showNotice(message: string, now: number): void {
    this.noticeExpiresAt = now + NOTICE_DURATION_MS;
    this.state = { ...this.state, temporaryNotice: message, statusMessage: message };
  }

  private temporaryNoticeExpired(now: number): boolean {
    return Boolean(this.state.temporaryNotice) && now >= this.noticeExpiresAt;
  }

  private refreshPreview(): void {
    this.state = { ...this.state, g2Preview: renderCompassDisplay(this.state) };
  }
}
