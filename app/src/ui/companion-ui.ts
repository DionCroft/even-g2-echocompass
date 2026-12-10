import type { SimulatedMicPreset, SimulatedMicSettings } from "../audio/simulated-mic";
import type { SoundProfile } from "../audio/filter-profiles";
import type { EchoCompassState, SensitivityMode } from "../compass/compass-state";
import type { CalibrationSessionStatus } from "../imu/calibration-session";
import type { SimulatedMotionPreset } from "../imu/simulated-motion";
import { formatDbfs, formatFrequency } from "../utils/format";
import type { DirectionSceneDescriptor, EchoCompassVisualScene } from "../visual/direction-scene";
import { selectDirectionScene } from "../visual/direction-scene-selection";
import { paintDirectionScene } from "../visual/pixel-direction-renderer";
import { renderCompassShell } from "./screens/compass-screen";

export interface CompanionUiCallbacks {
  readonly onStartSimulatedMic: (settings: SimulatedMicSettings) => void | Promise<void>;
  readonly onStopSimulatedMic: () => void | Promise<void>;
  readonly onStartBrowserMic: () => void | Promise<void>;
  readonly onStopBrowserMic: () => void | Promise<void>;
  readonly onScanAction: () => void;
  readonly onResetScan: () => void;
  readonly onSetProfile: (profile: SoundProfile) => void;
  readonly onSetSensitivity: (sensitivity: SensitivityMode) => void;
  readonly onStartCalibration: () => void;
  readonly onCancelCalibration: () => void;
  readonly onResetCalibration: () => void;
  readonly onExportCalibration: (format: "json" | "csv") => void;
  readonly onRunMotionDiagnostic: (preset: SimulatedMotionPreset) => void;
}

export interface CompanionUiOptions {
  readonly showDevTools: boolean;
}

export interface CompanionUiDiagnostics {
  readonly calibration: CalibrationSessionStatus;
  readonly lastInput: string;
}

export interface CompanionUi {
  update(state: EchoCompassState, diagnostics: CompanionUiDiagnostics): void;
  setMessage(message: string): void;
}

export function createCompanionUi(
  root: HTMLElement,
  callbacks: CompanionUiCallbacks,
  options: CompanionUiOptions
): CompanionUi {
  root.innerHTML = renderCompassShell(options.showDevTools);
  bindControls(root, callbacks);
  const fields = collectFields(root);
  let latestMessage = "";
  let visualPaused = false;
  let labOverride: DirectionSceneDescriptor | null = null;
  let latestDescriptor: DirectionSceneDescriptor | null = null;
  bindVisualLab(root, {
    setPaused(paused) {
      visualPaused = paused;
    },
    setOverride(descriptor) {
      labOverride = descriptor;
      if (descriptor) {
        updateVisualPreview(root, fields, descriptor);
      }
    },
    getDescriptor() {
      return labOverride ?? latestDescriptor;
    }
  });

  return {
    update(state, diagnostics) {
      updateFields(root, fields, state, diagnostics, latestMessage);
      latestDescriptor = selectDirectionScene(state);
      if (!visualPaused) {
        updateVisualPreview(root, fields, labOverride ?? latestDescriptor);
      }
    },
    setMessage(message) {
      latestMessage = message;
      setField(fields, "status-message", message);
    }
  };
}

function collectFields(root: HTMLElement): Map<string, HTMLElement> {
  return new Map(
    [...root.querySelectorAll<HTMLElement>("[data-field]")]
      .map((element) => [element.dataset.field ?? "", element] as const)
      .filter(([name]) => Boolean(name))
  );
}

function updateFields(
  root: HTMLElement,
  fields: Map<string, HTMLElement>,
  state: EchoCompassState,
  diagnostics: CompanionUiDiagnostics,
  latestMessage: string
): void {
  const result = state.lastScanResult;
  setField(fields, "mode", state.mode);
  setField(fields, "phase", state.phase.replace(/-/g, " "));
  setField(fields, "relative-level", Math.round(state.live.relativeLevelPercent));
  setWidth(fields, "level-bar", state.live.relativeLevelPercent);
  setField(fields, "profile-dbfs", formatDbfs(state.live.selectedProfileDbfs));
  setField(fields, "noise-floor", formatDbfs(state.live.noiseFloorDbfs));
  setField(fields, "above-floor", `${state.live.signalAboveFloorDb.toFixed(1)} dB`);
  setField(fields, "peak", formatFrequency(state.live.dominantFrequency));
  setField(fields, "clip", state.live.clipped ? `${(state.live.clipRatio * 100).toFixed(1)}%` : "No");
  setField(fields, "input-source", state.audioSource);
  setField(fields, "bridge", state.bridgeStatus);
  setField(fields, "microphone", state.microphoneStatus);
  setField(fields, "imu", state.imuStatus);
  setField(fields, "motion", state.imu.motion?.hint ?? "Not measured");
  setField(fields, "imu-raw-x", formatRawAxis(state.imu.raw?.x));
  setField(fields, "imu-raw-y", formatRawAxis(state.imu.raw?.y));
  setField(fields, "imu-raw-z", formatRawAxis(state.imu.raw?.z));
  setField(fields, "imu-sample-rate", state.imu.motion?.sampleRateHz
    ? `${state.imu.motion.sampleRateHz.toFixed(1)} Hz`
    : "--");
  setField(fields, "last-input", diagnostics.lastInput || "None");
  setField(fields, "status-message", latestMessage || state.statusMessage);
  setField(fields, "scan-method", state.scan.method);
  setField(fields, "profile", state.profile);
  setField(fields, "sensitivity", state.sensitivity);
  setField(fields, "progress-label", `${Math.round(state.scan.progress * 100)}%`);
  setWidth(fields, "scan-progress", state.scan.progress * 100);
  setField(fields, "samples", `${state.scan.sampleCount} valid / ${state.scan.rejectedSampleCount} rejected`);
  const evidence = state.scan.evidence;
  setField(fields, "scan-imu-axis", evidence.axis?.toUpperCase() ?? "--");
  setField(
    fields,
    "scan-imu-position",
    `${formatSignedValue(evidence.lastImuPosition)} / ${formatSignedValue(evidence.imuDelta)}`
  );
  setField(
    fields,
    "scan-progress-delta",
    `${formatProgress(evidence.sweepProgress)} / ${formatSignedValue(evidence.progressDelta)}`
  );
  setField(
    fields,
    "scan-sound-delta",
    `${formatSignedDb(evidence.signalAboveFloorDb)} / ${formatSignedDb(evidence.signalDeltaDb)}`
  );
  setField(fields, "scan-sound-trend", evidence.soundTrend.replace(/^./, (letter) => letter.toUpperCase()));
  setField(fields, "scan-motion-samples", evidence.movementLinkedSamples);
  setField(
    fields,
    "scan-stationary-samples",
    `${evidence.duplicatePositionSamples} same / ${evidence.stationarySoundChanges} changed`
  );
  setField(fields, "direction", result?.direction ?? "Scan needed");
  setField(fields, "confidence", result?.confidence ?? "--");
  setField(fields, "quality", result?.quality ?? "--");
  setField(fields, "g2-preview", state.g2Preview);
  setField(fields, "orientation-progress", `${Math.round(state.visual.orientationProgress * 100)}%`);
  setField(fields, "hold-progress", `${Math.round(state.visual.holdProgress * 100)}%`);
  setField(fields, "movement-ack", state.visual.movementAcknowledged ? "Yes" : "No");
  setField(fields, "left-reached", state.visual.leftReached ? "Yes" : "No");
  setField(fields, "reverse-movement", state.visual.reverseMovementDetected ? "Yes" : "No");
  setField(fields, "wrong-way", state.visual.wrongWayDetected ? "Yes" : "No");
  setField(fields, "temporary-axis", state.handshake?.candidateAxis ?? "--");
  setField(fields, "temporary-axis-quality", state.handshake?.quality ?? "unknown");
  setField(fields, "current-bin", state.visual.currentBinIndex + 1);
  setField(fields, "strongest-bin", state.visual.strongestBinIndex === null
    ? "--"
    : state.visual.strongestBinIndex + 1);
  root.querySelectorAll<HTMLElement>("[data-bin]").forEach((bar) => {
    const index = Number(bar.dataset.bin ?? -1);
    const level = state.visual.binLevels[index] ?? 0;
    bar.style.height = `${Math.max(4, Math.min(100, level))}%`;
    bar.classList.toggle("is-current", index === state.visual.currentBinIndex);
    bar.classList.toggle("is-strongest", index === state.visual.strongestBinIndex);
  });

  const calibration = diagnostics.calibration;
  setField(fields, "calibration-stage", calibration.stage.replace(/-/g, " "));
  setField(fields, "calibration-message", calibration.message);
  setField(fields, "calibration-stored", state.imu.calibrated ? "Yes" : "No - timed sweep active");
  setField(fields, "calibration-samples", calibration.sampleCount);
  setField(fields, "calibration-quality", calibration.evaluation?.quality
    ? `${Math.round(calibration.evaluation.quality.qualityScore * 100)}%`
    : "--");
  setField(
    fields,
    "calibration-axis",
    calibration.evaluation?.candidateAxis ?? state.imu.calibration?.axis ?? "--"
  );
  setWidth(fields, "calibration-progress", calibration.progress * 100);

  root.querySelectorAll<HTMLButtonElement>("[data-profile]").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.profile === state.profile));
  });
  root.querySelectorAll<HTMLButtonElement>("[data-sensitivity]").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.sensitivity === state.sensitivity));
  });
}

function formatRawAxis(value: number | undefined): string {
  return Number.isFinite(value) ? (value as number).toFixed(4) : "--";
}

function formatSignedValue(value: number | null): string {
  if (!Number.isFinite(value)) return "--";
  const number = value as number;
  return `${number >= 0 ? "+" : ""}${number.toFixed(4)}`;
}

function formatProgress(value: number | null): string {
  return Number.isFinite(value) ? `${Math.round((value as number) * 100)}%` : "--";
}

function formatSignedDb(value: number | null): string {
  if (!Number.isFinite(value)) return "--";
  const number = value as number;
  return `${number >= 0 ? "+" : ""}${number.toFixed(1)} dB`;
}

function bindControls(root: HTMLElement, callbacks: CompanionUiCallbacks): void {
  bind(root, "start-sim", () => callbacks.onStartSimulatedMic(readSimulatedSettings(root)));
  bind(root, "stop-sim", callbacks.onStopSimulatedMic);
  bind(root, "start-browser", callbacks.onStartBrowserMic);
  bind(root, "stop-browser", callbacks.onStopBrowserMic);
  bind(root, "scan", callbacks.onScanAction);
  bind(root, "reset-scan", callbacks.onResetScan);
  bind(root, "start-calibration", callbacks.onStartCalibration);
  bind(root, "cancel-calibration", callbacks.onCancelCalibration);
  bind(root, "reset-calibration", callbacks.onResetCalibration);
  bind(root, "export-json", () => callbacks.onExportCalibration("json"));
  bind(root, "export-csv", () => callbacks.onExportCalibration("csv"));
  bind(root, "run-motion", () => callbacks.onRunMotionDiagnostic(readMotionPreset(root)));

  root.querySelectorAll<HTMLButtonElement>("[data-profile]").forEach((button) => {
    button.addEventListener("click", () => callbacks.onSetProfile(button.dataset.profile as SoundProfile));
  });
  root.querySelectorAll<HTMLButtonElement>("[data-sensitivity]").forEach((button) => {
    button.addEventListener("click", () => callbacks.onSetSensitivity(button.dataset.sensitivity as SensitivityMode));
  });
}

interface VisualLabBinding {
  readonly setPaused: (paused: boolean) => void;
  readonly setOverride: (descriptor: DirectionSceneDescriptor | null) => void;
  readonly getDescriptor: () => DirectionSceneDescriptor | null;
}

function bindVisualLab(root: HTMLElement, binding: VisualLabBinding): void {
  root.querySelector<HTMLInputElement>('[data-control="pause-visuals"]')?.addEventListener("change", (event) => {
    binding.setPaused((event.currentTarget as HTMLInputElement).checked);
  });
  root.querySelectorAll<HTMLButtonElement>("[data-guided-scene]").forEach((button) => {
    button.addEventListener("click", () => {
      const descriptor = binding.getDescriptor();
      if (!descriptor) return;
      binding.setOverride(labDescriptor(
        descriptor,
        button.dataset.guidedScene as EchoCompassVisualScene,
        button.dataset.guidedVariant
      ));
    });
  });
  root.querySelector<HTMLButtonElement>('[data-action="follow-live-visual"]')?.addEventListener("click", () => {
    binding.setOverride(null);
  });
  root.querySelector<HTMLButtonElement>('[data-action="preview-result"]')?.addEventListener("click", () => {
    const descriptor = binding.getDescriptor();
    if (!descriptor) return;
    const direction = root.querySelector<HTMLSelectElement>('[data-control="result-direction"]')?.value;
    const confidence = root.querySelector<HTMLSelectElement>('[data-control="result-confidence"]')?.value;
    binding.setOverride({
      ...descriptor,
      scene: "result",
      resultDirection: isResultDirection(direction) ? direction : "Centre",
      confidence: confidence === "High" || confidence === "Medium" ? confidence : "Low"
    });
  });
}

function updateVisualPreview(
  root: HTMLElement,
  fields: Map<string, HTMLElement>,
  descriptor: DirectionSceneDescriptor
): void {
  const canvas = root.querySelector<HTMLCanvasElement>('[data-field="visual-preview"]');
  if (canvas) paintDirectionScene(canvas, descriptor);
  setField(fields, "visual-scene", descriptor.scene.replace(/-/g, " "));
}

function labDescriptor(
  base: DirectionSceneDescriptor,
  scene: EchoCompassVisualScene,
  variant?: string
): DirectionSceneDescriptor {
  const changes: {
    scene: EchoCompassVisualScene;
    frame: 0 | 1;
    orientationBucket?: DirectionSceneDescriptor["orientationBucket"];
    holdBucket?: DirectionSceneDescriptor["holdBucket"];
    currentBinIndex?: number;
    strongestBinIndex?: number | null;
  } = { scene, frame: 0 };
  if (scene === "movement-detected") {
    changes.orientationBucket = variant === "partial" ? 1 : 3;
  }
  if (scene === "left-reached") changes.orientationBucket = 4;
  if (scene === "hold-left") {
    changes.orientationBucket = 4;
    changes.holdBucket = 2;
  }
  if (scene === "sweep-right") changes.currentBinIndex = variant === "timed" ? 4 : 6;
  if (scene === "wrong-way") changes.currentBinIndex = 2;
  if (scene === "no-clear-direction") changes.strongestBinIndex = null;
  return Object.freeze({ ...base, ...changes });
}

function isResultDirection(value: string | undefined): value is NonNullable<DirectionSceneDescriptor["resultDirection"]> {
  return ["Far left", "Left", "Slight left", "Centre", "Slight right", "Right", "Far right"].includes(value ?? "");
}

function bind(root: HTMLElement, action: string, callback: () => void | Promise<void>): void {
  root.querySelector<HTMLButtonElement>(`[data-action="${action}"]`)?.addEventListener("click", () => {
    void callback();
  });
}

function readSimulatedSettings(root: HTMLElement): SimulatedMicSettings {
  const preset = root.querySelector<HTMLSelectElement>('[data-control="preset"]')?.value as SimulatedMicPreset;
  const levelPercent = Number(root.querySelector<HTMLInputElement>('[data-control="level"]')?.value ?? 55);
  const frequencyHz = Number(root.querySelector<HTMLInputElement>('[data-control="frequency"]')?.value ?? 1000);
  return { preset, levelPercent, frequencyHz };
}

function readMotionPreset(root: HTMLElement): SimulatedMotionPreset {
  return root.querySelector<HTMLSelectElement>('[data-control="motion-preset"]')?.value as SimulatedMotionPreset;
}

function setField(fields: Map<string, HTMLElement>, name: string, value: string | number): void {
  const element = fields.get(name);
  if (element && element.textContent !== String(value)) {
    element.textContent = String(value);
  }
}

function setWidth(fields: Map<string, HTMLElement>, name: string, percent: number): void {
  const element = fields.get(name);
  if (element) {
    element.style.width = `${Math.max(0, Math.min(100, percent))}%`;
  }
}
