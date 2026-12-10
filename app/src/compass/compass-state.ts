import type { AudioSource } from "../audio/audio-service";
import type { FrequencyBand, NoiseState } from "../audio/frequency-bands";
import type { SoundProfile } from "../audio/filter-profiles";
import type { ImuAxisCalibration, MotionAnalysis, RawImuVector } from "../imu/imu-types";
import type { SweepHandshakeState } from "../imu/sweep-handshake";
import { createSweepVisualState, type SweepVisualState } from "./sweep-visual-state";
import { createInitialScanEvidenceState, type ScanEvidenceState } from "./scan-evidence";

export const sensitivityModes = ["Low", "Normal", "High"] as const;
export type SensitivityMode = (typeof sensitivityModes)[number];

export type EchoCompassPhase =
  | "booting"
  | "starting-microphone"
  | "calibrating-noise"
  | "ready"
  | "orienting-left"
  | "left-reached"
  | "holding-left"
  | "scanning"
  | "result"
  | "no-clear-direction"
  | "microphone-unavailable"
  | "suspended"
  | "resuming"
  | "exit-requested"
  | "error";

export type CompassMode = "browser" | "simulator" | "g2";
export type BridgeStatus = "Unavailable" | "Available";
export type MicrophoneStatus = "Idle" | "Listening" | "Unavailable" | "Browser dev" | "Simulated";
export type ImuStatus = "Unavailable" | "Starting" | "Available" | "Timed sweep";
export type ConfidenceLevel = "Low" | "Medium" | "High";
export type ScanQuality = "Poor" | "Fair" | "Good";
export type ScanMethod = "timed-sweep" | "calibrated-axis" | "temporary-axis";
export type DirectionLabel =
  | "Far left"
  | "Left"
  | "Slight left"
  | "Centre"
  | "Slight right"
  | "Right"
  | "Far right";
export type ScanDirection = DirectionLabel | "No clear direction";

export interface LiveAudioState {
  readonly rms: number;
  readonly dbfs: number;
  readonly overallLevelPercent: number;
  readonly relativeLevelPercent: number;
  readonly selectedProfileDbfs: number;
  readonly noiseFloorDbfs: number;
  readonly signalAboveFloorDb: number;
  readonly peak: number;
  readonly clipped: boolean;
  readonly clipRatio: number;
  readonly dominantFrequency: number | null;
  readonly band: FrequencyBand;
  readonly noiseState: NoiseState;
  readonly updatedAt: number | null;
}

export interface ScanResult {
  readonly direction: ScanDirection;
  readonly confidence: ConfidenceLevel;
  readonly quality: ScanQuality;
  readonly method: ScanMethod;
  readonly levelPercent: number;
  readonly peakAboveNoiseDb: number;
  readonly dominantFrequency: number | null;
  readonly profile: SoundProfile;
  readonly validSampleCount: number;
  readonly rejectedSampleCount: number;
  readonly completeness: number;
  readonly meter: string;
  readonly reason?: string;
}

export interface EchoCompassState {
  readonly appName: "EchoCompass";
  readonly phase: EchoCompassPhase;
  readonly mode: CompassMode;
  readonly bridgeStatus: BridgeStatus;
  readonly bridgeAvailable: boolean;
  readonly microphoneStatus: MicrophoneStatus;
  readonly imuStatus: ImuStatus;
  readonly audioSource: AudioSource;
  readonly listening: boolean;
  readonly profile: SoundProfile;
  readonly sensitivity: SensitivityMode;
  readonly live: LiveAudioState;
  readonly scan: {
    readonly startedAt: number | null;
    readonly elapsedMs: number;
    readonly durationMs: number;
    readonly progress: number;
    readonly sampleCount: number;
    readonly rejectedSampleCount: number;
    readonly method: ScanMethod;
    readonly evidence: ScanEvidenceState;
  };
  readonly imu: {
    readonly raw: RawImuVector | null;
    readonly motion: MotionAnalysis | null;
    readonly calibrated: boolean;
    readonly calibration: ImuAxisCalibration | null;
    readonly calibratedProgress: number | null;
  };
  readonly handshake: SweepHandshakeState | null;
  readonly visual: SweepVisualState;
  readonly lastScanResult: ScanResult | null;
  readonly statusMessage: string;
  readonly temporaryNotice: string | null;
  readonly g2Preview: string;
}

export interface InitialEchoCompassOptions {
  readonly profile?: SoundProfile;
  readonly sensitivity?: SensitivityMode;
  readonly calibration?: ImuAxisCalibration | null;
}

export function createInitialEchoCompassState(options: InitialEchoCompassOptions = {}): EchoCompassState {
  return {
    appName: "EchoCompass",
    phase: "booting",
    mode: "browser",
    bridgeStatus: "Unavailable",
    bridgeAvailable: false,
    microphoneStatus: "Idle",
    imuStatus: "Unavailable",
    audioSource: "none",
    listening: false,
    profile: options.profile ?? "All",
    sensitivity: options.sensitivity ?? "Normal",
    live: {
      rms: 0,
      dbfs: -120,
      overallLevelPercent: 0,
      relativeLevelPercent: 0,
      selectedProfileDbfs: -120,
      noiseFloorDbfs: -72,
      signalAboveFloorDb: 0,
      peak: 0,
      clipped: false,
      clipRatio: 0,
      dominantFrequency: null,
      band: "Low",
      noiseState: "Quiet",
      updatedAt: null
    },
    scan: {
      startedAt: null,
      elapsedMs: 0,
      durationMs: 5000,
      progress: 0,
      sampleCount: 0,
      rejectedSampleCount: 0,
      method: options.calibration ? "calibrated-axis" : "timed-sweep",
      evidence: createInitialScanEvidenceState()
    },
    imu: {
      raw: null,
      motion: null,
      calibrated: Boolean(options.calibration),
      calibration: options.calibration ?? null,
      calibratedProgress: null
    },
    handshake: null,
    visual: createSweepVisualState(),
    lastScanResult: null,
    statusMessage: "Starting EchoCompass.",
    temporaryNotice: null,
    g2Preview: "EchoCompass\nStarting..."
  };
}
