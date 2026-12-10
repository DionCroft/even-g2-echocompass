import type { AudioAnalysis } from "../audio/audio-service";
import type { SoundProfile } from "../audio/filter-profiles";
import type { ImuAxis, MotionAnalysis } from "../imu/imu-types";
import type { ScanResult, SensitivityMode } from "./compass-state";
import type { ScanMethod } from "./compass-state";
import {
  assignSampleToBin,
  estimateDirection,
  sweepBins,
  type ScanSample
} from "./direction-estimator";
import {
  createSweepVisualState,
  type SweepVisualState
} from "./sweep-visual-state";
import {
  createInitialScanEvidenceState,
  MINIMUM_RAW_IMU_DELTA,
  MINIMUM_SOUND_CHANGE_DB,
  MINIMUM_SWEEP_PROGRESS_DELTA,
  soundTrendFor,
  toScanEvidenceSummary,
  type ScanEvidenceState
} from "./scan-evidence";

export interface ScanSessionOptions {
  readonly startedAt: number;
  readonly durationMs: number;
  readonly sensitivity: SensitivityMode;
  readonly profile: SoundProfile;
  readonly method?: ScanMethod;
}

export interface ScanAnalysisContext {
  readonly relativeLevelPercent: number;
  readonly signalAboveNoiseDb: number;
  readonly calibratedProgress: number | null;
  readonly motion: MotionAnalysis | null;
  /** Raw per-scan motion coordinate, not an angle or physical position. */
  readonly imuAxis: ImuAxis | null;
  readonly imuPosition: number | null;
}

interface ScanObservation {
  readonly axis: ImuAxis | null;
  readonly imuPosition: number | null;
  readonly sweepProgress: number | null;
  readonly levelPercent: number;
  readonly signalAboveNoiseDb: number;
}

export class ScanSession {
  private readonly samples: ScanSample[] = [];
  private currentBinIndex = 0;
  private rejectedSampleCount = 0;
  private evidence: ScanEvidenceState = createInitialScanEvidenceState();
  private previousObservation: ScanObservation | null = null;

  constructor(private readonly options: ScanSessionOptions) {}

  get startedAt(): number {
    return this.options.startedAt;
  }

  get durationMs(): number {
    return this.options.durationMs;
  }

  get sampleCount(): number {
    return this.samples.length;
  }

  get rejectedCount(): number {
    return this.rejectedSampleCount;
  }

  get evidenceState(): ScanEvidenceState {
    return this.evidence;
  }

  addAnalysis(analysis: AudioAnalysis, context: ScanAnalysisContext): void {
    if (!analysis.spectrumUpdated) {
      return;
    }
    if (!Number.isFinite(context.signalAboveNoiseDb)) {
      this.rejectedSampleCount += 1;
      return;
    }
    const sample: ScanSample = {
      timestamp: analysis.timestamp,
      levelPercent: context.relativeLevelPercent,
      signalAboveNoiseDb: context.signalAboveNoiseDb,
      clipRatio: analysis.clipRatio,
      calibratedProgress: context.calibratedProgress,
      dominantFrequency: analysis.dominantFrequency,
      band: analysis.band,
      motion: context.motion
    };
    if (!this.rememberEvidence(context)) {
      this.rejectedSampleCount += 1;
      return;
    }
    this.samples.push(sample);
    this.currentBinIndex = sweepBins.indexOf(assignSampleToBin(
      sample,
      this.options.startedAt,
      this.options.durationMs,
      this.options.method ?? "timed-sweep"
    ));
  }

  elapsedMs(now = Date.now()): number {
    return Math.max(0, now - this.options.startedAt);
  }

  isComplete(now = Date.now()): boolean {
    return this.elapsedMs(now) >= this.options.durationMs;
  }

  finish(now = Date.now(), finishedEarly = false): ScanResult {
    return estimateDirection(this.samples, {
      sensitivity: this.options.sensitivity,
      profile: this.options.profile,
      scanStartTime: this.options.startedAt,
      scanEndTime: Math.max(now, this.options.startedAt),
      scanDurationMs: this.options.durationMs,
      finishedEarly,
      preferredMethod: this.options.method,
      evidence: toScanEvidenceSummary(this.evidence)
    });
  }

  /** Returns detached, bounded values so rendering cannot mutate scan samples. */
  getVisualSnapshot(changes: Partial<SweepVisualState> = {}): SweepVisualState {
    const levels = sweepBins.map((_, index) => robustLevel(
      this.samples
        .filter((sample) => sweepBins.indexOf(assignSampleToBin(
          sample,
          this.options.startedAt,
          this.options.durationMs,
          this.options.method ?? "timed-sweep"
        )) === index)
        .map((sample) => sample.levelPercent)
    ));
    const strongestBinIndex = strongestStableBin(levels, this.samples, this.options);
    return createSweepVisualState({
      ...changes,
      currentBinIndex: this.currentBinIndex,
      strongestBinIndex,
      binLevels: levels
    });
  }

  /**
   * A raw IMU coordinate becomes useful only when it changes. This makes a
   * sweep an audio-versus-motion comparison rather than an audio callback
   * counter: a stationary microphone must not fill one sector with samples.
   */
  private rememberEvidence(context: ScanAnalysisContext): boolean {
    const imuPosition = finiteNumber(context.imuPosition);
    const sweepProgress = finiteNumber(context.calibratedProgress);
    const levelPercent = finiteNumber(context.relativeLevelPercent) ?? 0;
    const signalAboveNoiseDb = finiteNumber(context.signalAboveNoiseDb) ?? 0;
    const previous = this.previousObservation;
    const sameAxis = previous?.axis === context.imuAxis;
    const imuDelta = previous && sameAxis
      ? difference(imuPosition, previous.imuPosition)
      : null;
    const progressDelta = previous
      ? difference(sweepProgress, previous.sweepProgress)
      : null;
    const signalDeltaDb = previous
      ? signalAboveNoiseDb - previous.signalAboveNoiseDb
      : null;
    const relativeLevelDelta = previous
      ? levelPercent - previous.levelPercent
      : null;
    const coordinateAvailable = (this.options.method ?? "timed-sweep") !== "timed-sweep" &&
      (imuPosition !== null || sweepProgress !== null);
    const moved = Math.abs(imuDelta ?? 0) >= MINIMUM_RAW_IMU_DELTA ||
      Math.abs(progressDelta ?? 0) >= MINIMUM_SWEEP_PROGRESS_DELTA;
    const soundChanged = Math.abs(signalDeltaDb ?? 0) >= MINIMUM_SOUND_CHANGE_DB;
    let accepted = true;
    let movementLinkedSamples = this.evidence.movementLinkedSamples;
    let duplicatePositionSamples = this.evidence.duplicatePositionSamples;
    let stationarySoundChanges = this.evidence.stationarySoundChanges;

    if (previous && coordinateAvailable && !moved) {
      accepted = false;
      if (soundChanged) {
        stationarySoundChanges += 1;
      } else {
        duplicatePositionSamples += 1;
      }
    } else if (previous && coordinateAvailable && moved) {
      movementLinkedSamples += 1;
    }

    this.evidence = Object.freeze({
      axis: context.imuAxis,
      lastImuPosition: imuPosition,
      imuDelta,
      sweepProgress,
      progressDelta,
      signalAboveFloorDb: signalAboveNoiseDb,
      signalDeltaDb,
      relativeLevelDelta,
      soundTrend: soundTrendFor(signalDeltaDb),
      observedSampleCount: this.evidence.observedSampleCount + 1,
      movementLinkedSamples,
      duplicatePositionSamples,
      stationarySoundChanges,
      lastSampleAccepted: accepted
    });
    this.previousObservation = {
      axis: context.imuAxis,
      imuPosition,
      sweepProgress,
      levelPercent,
      signalAboveNoiseDb
    };
    return accepted;
  }
}

function finiteNumber(value: number | null | undefined): number | null {
  return Number.isFinite(value) ? value as number : null;
}

function difference(current: number | null, previous: number | null): number | null {
  return current === null || previous === null ? null : current - previous;
}

function robustLevel(values: readonly number[]): number {
  if (values.length < 2) {
    return 0;
  }
  const sorted = [...values].sort((left, right) => left - right);
  return percentile(sorted, 0.5) * 0.45 + percentile(sorted, 0.75) * 0.55;
}

function strongestStableBin(
  levels: readonly number[],
  samples: readonly ScanSample[],
  options: ScanSessionOptions
): number | null {
  let bestIndex: number | null = null;
  let bestLevel = 0;
  levels.forEach((level, index) => {
    const count = samples.filter((sample) => sweepBins.indexOf(assignSampleToBin(
      sample,
      options.startedAt,
      options.durationMs,
      options.method ?? "timed-sweep"
    )) === index).length;
    if (count >= 2 && level > bestLevel) {
      bestLevel = level;
      bestIndex = index;
    }
  });
  return bestIndex;
}

function percentile(sorted: readonly number[], fraction: number): number {
  if (sorted.length === 0) {
    return 0;
  }
  const position = (sorted.length - 1) * Math.max(0, Math.min(1, fraction));
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  const blend = position - lower;
  return sorted[lower] * (1 - blend) + sorted[upper] * blend;
}
