import type { FrequencyBand } from "../audio/frequency-bands";
import type { SoundProfile } from "../audio/filter-profiles";
import { sensitivityThresholds } from "../audio/noise-floor";
import type { MotionAnalysis } from "../imu/imu-types";
import { clamp, clamp01 } from "../utils/clamp";
import { directionToArrowMeter } from "./arrow-meter";
import type { ScanEvidenceSummary } from "./scan-evidence";
import type {
  ConfidenceLevel,
  DirectionLabel,
  ScanMethod,
  ScanQuality,
  ScanResult,
  SensitivityMode
} from "./compass-state";

export const sweepBins = [
  "far-left",
  "left",
  "slight-left",
  "centre-left",
  "centre",
  "centre-right",
  "slight-right",
  "right",
  "far-right"
] as const;

export type SweepBin = (typeof sweepBins)[number];

export interface ScanSample {
  readonly timestamp: number;
  readonly levelPercent: number;
  readonly signalAboveNoiseDb: number;
  readonly clipRatio?: number;
  readonly calibratedProgress?: number | null;
  readonly dominantFrequency?: number | null;
  readonly band?: FrequencyBand;
  readonly motion?: MotionAnalysis | null;
}

export interface DirectionEstimatorOptions {
  readonly sensitivity?: SensitivityMode;
  readonly profile?: SoundProfile;
  readonly scanStartTime?: number;
  readonly scanEndTime?: number;
  readonly scanDurationMs?: number;
  readonly finishedEarly?: boolean;
  readonly preferredMethod?: ScanMethod;
  /** Summary of how well the accepted audio samples were linked to motion. */
  readonly evidence?: ScanEvidenceSummary;
}

interface BinStats {
  levels: number[];
  aboveNoise: number[];
  frequencies: number[];
  clippingTotal: number;
}

export function estimateDirection(
  samples: readonly ScanSample[],
  options: DirectionEstimatorOptions = {}
): ScanResult {
  const sensitivity = options.sensitivity ?? "Normal";
  const thresholds = sensitivityThresholds[sensitivity];
  const profile = options.profile ?? "All";
  const startTime = options.scanStartTime ?? samples[0]?.timestamp ?? 0;
  const observedEnd = options.scanEndTime ?? samples[samples.length - 1]?.timestamp ?? startTime;
  const durationMs = Math.max(1, options.scanDurationMs ?? observedEnd - startTime);
  const completeness = clamp01((observedEnd - startTime) / durationMs);
  const calibratedCount = samples.filter((sample) => Number.isFinite(sample.calibratedProgress)).length;
  const method: ScanMethod = calibratedCount >= Math.max(4, Math.ceil(samples.length * 0.6))
    ? options.preferredMethod === "temporary-axis" ? "temporary-axis" : "calibrated-axis"
    : "timed-sweep";
  const bins = createBins();
  let rejectedSampleCount = 0;
  let clippedSampleCount = 0;

  for (const sample of samples) {
    if (
      !Number.isFinite(sample.levelPercent) ||
      !Number.isFinite(sample.signalAboveNoiseDb) ||
      sample.signalAboveNoiseDb < thresholds.minimumAboveFloorDb
    ) {
      rejectedSampleCount += 1;
      continue;
    }
    const index = sweepBins.indexOf(assignSampleToBin(sample, startTime, durationMs, method));
    const bin = bins[index];
    bin.levels.push(clamp(sample.levelPercent, 0, 100));
    bin.aboveNoise.push(sample.signalAboveNoiseDb);
    if (Number.isFinite(sample.dominantFrequency) && (sample.dominantFrequency ?? 0) > 0) {
      bin.frequencies.push(sample.dominantFrequency as number);
    }
    const clipRatio = clamp(sample.clipRatio ?? 0, 0, 1);
    bin.clippingTotal += clipRatio;
    if (clipRatio >= 0.02) {
      clippedSampleCount += 1;
    }
  }

  const validSampleCount = bins.reduce((total, bin) => total + bin.levels.length, 0);
  const common = {
    method,
    profile,
    validSampleCount,
    rejectedSampleCount,
    completeness
  };

  if (completeness < 0.35) {
    return noDirection("Sweep incomplete", common);
  }
  if (validSampleCount < thresholds.minimumValidSamples) {
    const reason = samples.length === 0 || rejectedSampleCount === samples.length
      ? "Signal too quiet"
      : "Not enough valid samples";
    return noDirection(reason, common);
  }

  const rawScores = bins.map((bin) => robustBinScore(bin.levels));
  const scores = rawScores.map((score, index) =>
    score * 0.72 + (rawScores[index - 1] ?? score) * 0.14 + (rawScores[index + 1] ?? score) * 0.14
  );
  const winnerIndex = indexOfMax(scores);
  const winner = bins[winnerIndex];
  const competitorIndex = strongestNonAdjacent(scores, winnerIndex);
  const competitorScore = competitorIndex === -1 ? 0 : scores[competitorIndex];
  const winnerAdvantage = scores[winnerIndex] - competitorScore;
  const peakAboveNoiseDb = percentile(winner.aboveNoise, 0.75);
  const clippingFraction = clippedSampleCount / Math.max(1, validSampleCount);
  const motion = aggregateMotion(samples);

  if (clippingFraction > 0.45) {
    return noDirection("Audio clipping", common, peakAboveNoiseDb);
  }
  if (motion?.state === "jerky" && motion.jerkScore > 8) {
    return noDirection("Too much sudden movement", common, peakAboveNoiseDb);
  }
  if (motion && motion.sampleCount >= 6 && !motion.motionPresent && completeness > 0.7) {
    return noDirection("Sweep incomplete", common, peakAboveNoiseDb);
  }
  if (method !== "timed-sweep" && options.evidence) {
    const evidence = options.evidence;
    if (evidence.observedSampleCount >= 6 && evidence.movementLinkedSamples < 2) {
      return noDirection("Not enough movement-linked samples", common, peakAboveNoiseDb);
    }
    if (
      evidence.stationarySoundChanges >= 3 &&
      evidence.stationarySoundChanges > evidence.movementLinkedSamples
    ) {
      return noDirection("Sound changed without movement", common, peakAboveNoiseDb);
    }
  }
  if (winner.levels.length < 2) {
    return noDirection("Isolated sound spike", common, peakAboveNoiseDb);
  }
  if (winnerAdvantage < thresholds.minimumWinnerAdvantageDb) {
    return noDirection(scoresSpread(scores) < 4 ? "Source too diffuse" : "Not enough contrast", common, peakAboveNoiseDb);
  }

  const confidence = confidenceFor({
    completeness,
    validSampleCount,
    winnerAdvantage,
    peakAboveNoiseDb,
    clippingFraction,
    motion,
    evidence: options.evidence,
    finishedEarly: options.finishedEarly === true
  });
  const quality = qualityFor(confidence, clippingFraction, completeness, motion);
  const direction = binToDirection(sweepBins[winnerIndex]);
  const dominantFrequency = winner.frequencies.length > 0
    ? percentile(winner.frequencies, 0.5)
    : null;

  return {
    direction,
    confidence,
    quality,
    method,
    levelPercent: clamp(scores[winnerIndex], 0, 100),
    peakAboveNoiseDb,
    dominantFrequency,
    profile,
    validSampleCount,
    rejectedSampleCount,
    completeness,
    meter: directionToArrowMeter(direction)
  };
}

export function assignSampleToBin(
  sample: ScanSample,
  startTime: number,
  durationMs: number,
  method: ScanMethod = "timed-sweep"
): SweepBin {
  const progress = method !== "timed-sweep" && Number.isFinite(sample.calibratedProgress)
    ? sample.calibratedProgress as number
    : (sample.timestamp - startTime) / Math.max(1, durationMs);
  const index = clamp(Math.floor(clamp01(progress) * sweepBins.length), 0, sweepBins.length - 1);
  return sweepBins[index];
}

export function binToDirection(bin: SweepBin): DirectionLabel {
  switch (bin) {
    case "far-left":
      return "Far left";
    case "left":
      return "Left";
    case "slight-left":
    case "centre-left":
      return "Slight left";
    case "centre":
      return "Centre";
    case "centre-right":
    case "slight-right":
      return "Slight right";
    case "right":
      return "Right";
    case "far-right":
      return "Far right";
  }
}

function createBins(): BinStats[] {
  return sweepBins.map(() => ({ levels: [], aboveNoise: [], frequencies: [], clippingTotal: 0 }));
}

function robustBinScore(values: readonly number[]): number {
  if (values.length === 0) {
    return 0;
  }
  if (values.length === 1) {
    return values[0] * 0.55;
  }
  return percentile(values, 0.5) * 0.45 + percentile(values, 0.75) * 0.55;
}

function percentile(values: readonly number[], fraction: number): number {
  if (values.length === 0) {
    return 0;
  }
  const sorted = [...values].sort((left, right) => left - right);
  const position = (sorted.length - 1) * clamp01(fraction);
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  const blend = position - lower;
  return sorted[lower] * (1 - blend) + sorted[upper] * blend;
}

function indexOfMax(values: readonly number[]): number {
  return values.reduce((best, value, index) => value > values[best] ? index : best, 0);
}

function strongestNonAdjacent(values: readonly number[], winnerIndex: number): number {
  let best = -1;
  for (let index = 0; index < values.length; index += 1) {
    if (Math.abs(index - winnerIndex) <= 1) {
      continue;
    }
    if (best === -1 || values[index] > values[best]) {
      best = index;
    }
  }
  return best;
}

function scoresSpread(values: readonly number[]): number {
  return values.length > 0 ? Math.max(...values) - Math.min(...values) : 0;
}

function aggregateMotion(samples: readonly ScanSample[]): MotionAnalysis | null {
  const motions = samples.map((sample) => sample.motion).filter((value): value is MotionAnalysis => Boolean(value));
  if (motions.length === 0) {
    return null;
  }
  const latest = motions[motions.length - 1];
  const worstJerk = Math.max(...motions.map((motion) => motion.jerkScore));
  const averageContinuity = motions.reduce((sum, motion) => sum + motion.continuity, 0) / motions.length;
  const averageSmoothness = motions.reduce((sum, motion) => sum + motion.smoothness, 0) / motions.length;
  return {
    ...latest,
    state: worstJerk > 8 || averageSmoothness < 0.2 ? "jerky" : latest.state,
    motionPresent: motions.some((motion) => motion.motionPresent),
    jerkScore: worstJerk,
    continuity: averageContinuity,
    smoothness: averageSmoothness
  };
}

function confidenceFor(input: {
  completeness: number;
  validSampleCount: number;
  winnerAdvantage: number;
  peakAboveNoiseDb: number;
  clippingFraction: number;
  motion: MotionAnalysis | null;
  evidence: ScanEvidenceSummary | undefined;
  finishedEarly: boolean;
}): ConfidenceLevel {
  let score = 0;
  score += input.completeness >= 0.9 ? 2 : input.completeness >= 0.65 ? 1 : 0;
  score += input.validSampleCount >= 18 ? 2 : input.validSampleCount >= 10 ? 1 : 0;
  score += input.winnerAdvantage >= 12 ? 2 : input.winnerAdvantage >= 6 ? 1 : 0;
  score += input.peakAboveNoiseDb >= 16 ? 2 : input.peakAboveNoiseDb >= 9 ? 1 : 0;
  if (input.clippingFraction > 0.1) score -= 1;
  if (input.motion?.state === "smooth") score += 1;
  if (input.motion?.state === "jerky") score -= 2;
  const evidence = input.evidence;
  if (evidence) {
    if (evidence.movementLinkedSamples >= 8) score += 1;
    if (evidence.stationarySoundChanges >= 2) score -= 1;
    if (evidence.duplicatePositionSamples >= 4) score -= 1;
  }
  if (input.finishedEarly) score -= 2;
  return score >= 7 ? "High" : score >= 4 ? "Medium" : "Low";
}

function qualityFor(
  confidence: ConfidenceLevel,
  clippingFraction: number,
  completeness: number,
  motion: MotionAnalysis | null
): ScanQuality {
  if (clippingFraction > 0.2 || completeness < 0.55 || motion?.state === "jerky") {
    return "Poor";
  }
  if (confidence === "High" && completeness >= 0.9) {
    return "Good";
  }
  return "Fair";
}

function noDirection(
  reason: string,
  common: {
    method: ScanMethod;
    profile: SoundProfile;
    validSampleCount: number;
    rejectedSampleCount: number;
    completeness: number;
  },
  peakAboveNoiseDb = 0
): ScanResult {
  return {
    direction: "No clear direction",
    confidence: "Low",
    quality: "Poor",
    method: common.method,
    levelPercent: 0,
    peakAboveNoiseDb,
    dominantFrequency: null,
    profile: common.profile,
    validSampleCount: common.validSampleCount,
    rejectedSampleCount: common.rejectedSampleCount,
    completeness: common.completeness,
    reason,
    meter: directionToArrowMeter("No clear direction")
  };
}
