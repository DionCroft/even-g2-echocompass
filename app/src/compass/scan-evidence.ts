import type { ImuAxis } from "../imu/imu-types";

export type SoundTrend = "unknown" | "rising" | "steady" | "falling";

/**
 * Per-scan memory for relating the latest audio observation to the preceding
 * usable IMU position. Raw IMU units are intentionally exposed as raw values:
 * they are not angles, metres, or a compass heading.
 */
export interface ScanEvidenceState {
  readonly axis: ImuAxis | null;
  readonly lastImuPosition: number | null;
  readonly imuDelta: number | null;
  readonly sweepProgress: number | null;
  readonly progressDelta: number | null;
  readonly signalAboveFloorDb: number | null;
  readonly signalDeltaDb: number | null;
  readonly relativeLevelDelta: number | null;
  readonly soundTrend: SoundTrend;
  readonly observedSampleCount: number;
  readonly movementLinkedSamples: number;
  readonly duplicatePositionSamples: number;
  readonly stationarySoundChanges: number;
  readonly lastSampleAccepted: boolean;
}

export interface ScanEvidenceSummary {
  readonly observedSampleCount: number;
  readonly movementLinkedSamples: number;
  readonly duplicatePositionSamples: number;
  readonly stationarySoundChanges: number;
}

export const MINIMUM_RAW_IMU_DELTA = 0.0025;
export const MINIMUM_SWEEP_PROGRESS_DELTA = 0.01;
export const MINIMUM_SOUND_CHANGE_DB = 1.5;

export function createInitialScanEvidenceState(): ScanEvidenceState {
  return Object.freeze({
    axis: null,
    lastImuPosition: null,
    imuDelta: null,
    sweepProgress: null,
    progressDelta: null,
    signalAboveFloorDb: null,
    signalDeltaDb: null,
    relativeLevelDelta: null,
    soundTrend: "unknown",
    observedSampleCount: 0,
    movementLinkedSamples: 0,
    duplicatePositionSamples: 0,
    stationarySoundChanges: 0,
    lastSampleAccepted: false
  });
}

export function toScanEvidenceSummary(state: ScanEvidenceState): ScanEvidenceSummary {
  return Object.freeze({
    observedSampleCount: state.observedSampleCount,
    movementLinkedSamples: state.movementLinkedSamples,
    duplicatePositionSamples: state.duplicatePositionSamples,
    stationarySoundChanges: state.stationarySoundChanges
  });
}

export function soundTrendFor(signalDeltaDb: number | null): SoundTrend {
  if (!Number.isFinite(signalDeltaDb)) return "unknown";
  if ((signalDeltaDb as number) >= MINIMUM_SOUND_CHANGE_DB) return "rising";
  if ((signalDeltaDb as number) <= -MINIMUM_SOUND_CHANGE_DB) return "falling";
  return "steady";
}
