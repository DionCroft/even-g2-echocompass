import { clamp01 } from "../utils/clamp";
import type { ImuAxis, ImuAxisCalibration } from "./imu-types";

export type CalibrationStage = "still" | "left-to-right" | "right-to-left";

export interface CalibrationSample {
  readonly timestamp: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly stage: CalibrationStage;
  readonly progress: number;
}

export interface AxisCalibrationQuality {
  readonly axis: ImuAxis;
  readonly forwardCorrelation: number;
  readonly reverseCorrelation: number;
  readonly forwardMonotonicity: number;
  readonly reverseMonotonicity: number;
  readonly stationaryNoise: number;
  readonly sweepRange: number;
  readonly reversalCount: number;
  readonly repeatability: number;
  readonly dominance: number;
  readonly qualityScore: number;
  readonly accepted: boolean;
}

export interface CalibrationEvaluation {
  readonly accepted: boolean;
  readonly candidateAxis: ImuAxis | null;
  readonly quality: AxisCalibrationQuality | null;
  readonly axes: Record<ImuAxis, AxisCalibrationQuality>;
  readonly calibration: ImuAxisCalibration | null;
  readonly message: string;
}

const AXES: readonly ImuAxis[] = ["x", "y", "z"];
const MIN_CORRELATION = 0.75;

export function evaluateCalibration(
  samples: readonly CalibrationSample[],
  createdAt = Date.now()
): CalibrationEvaluation {
  const ranges = Object.fromEntries(AXES.map((axis) => [axis, sweepRange(samples, axis)])) as Record<
    ImuAxis,
    number
  >;
  const axes = Object.fromEntries(
    AXES.map((axis) => [axis, evaluateAxis(samples, axis, ranges)])
  ) as Record<ImuAxis, AxisCalibrationQuality>;
  const ranked = [...AXES].sort((left, right) => axes[right].qualityScore - axes[left].qualityScore);
  const candidateAxis = ranked[0] ?? null;
  const quality = candidateAxis ? axes[candidateAxis] : null;

  if (!candidateAxis || !quality?.accepted) {
    return {
      accepted: false,
      candidateAxis,
      quality,
      axes,
      calibration: null,
      message: "Calibration unsuitable - using timed sweep"
    };
  }

  const forward = stageValues(samples, "left-to-right", candidateAxis);
  const reverse = stageValues(samples, "right-to-left", candidateAxis);
  if (forward.length < 3 || reverse.length < 3) {
    return {
      accepted: false,
      candidateAxis,
      quality,
      axes,
      calibration: null,
      message: "Calibration unsuitable - using timed sweep"
    };
  }

  const leftReference = (averageEdge(forward, "start") + averageEdge(reverse, "end")) / 2;
  const rightReference = (averageEdge(forward, "end") + averageEdge(reverse, "start")) / 2;
  const calibration: ImuAxisCalibration = {
    version: 1,
    axis: candidateAxis,
    polarity: rightReference >= leftReference ? 1 : -1,
    leftReference,
    rightReference,
    stationaryNoise: quality.stationaryNoise,
    qualityScore: quality.qualityScore,
    createdAt
  };

  return {
    accepted: true,
    candidateAxis,
    quality,
    axes,
    calibration,
    message: `Calibrated raw ${candidateAxis}-axis; approximate assistance enabled`
  };
}

function evaluateAxis(
  samples: readonly CalibrationSample[],
  axis: ImuAxis,
  ranges: Record<ImuAxis, number>
): AxisCalibrationQuality {
  const still = stageValues(samples, "still", axis);
  const forwardSamples = samples.filter((sample) => sample.stage === "left-to-right");
  const reverseSamples = samples.filter((sample) => sample.stage === "right-to-left");
  const forward = forwardSamples.map((sample) => sample[axis]);
  const reverse = reverseSamples.map((sample) => sample[axis]);
  const forwardCorrelation = pearson(
    forward,
    forwardSamples.map((sample) => sample.progress)
  );
  const reverseCorrelation = pearson(
    reverse,
    reverseSamples.map((sample) => sample.progress)
  );
  const stationaryNoise = range(still);
  const axisSweepRange = Math.max(range(forward), range(reverse));
  const secondRange = Math.max(...AXES.filter((item) => item !== axis).map((item) => ranges[item]), 1e-9);
  const dominance = axisSweepRange / secondRange;
  const forwardMonotonicity = monotonicity(forward, Math.sign(forwardCorrelation));
  const reverseMonotonicity = monotonicity(reverse, Math.sign(reverseCorrelation));
  const reversalCount = countReversals(forward) + countReversals(reverse);
  const repeatability = calculateRepeatability(forward, reverse, axisSweepRange);
  const correlationsReverse = forwardCorrelation * reverseCorrelation < 0;
  const rangeRatio = axisSweepRange / Math.max(stationaryNoise, 1e-9);
  const qualityScore = clamp01(
    0.25 * Math.min(Math.abs(forwardCorrelation), Math.abs(reverseCorrelation)) +
      0.2 * Math.min(forwardMonotonicity, reverseMonotonicity) +
      0.2 * clamp01(rangeRatio / 8) +
      0.2 * repeatability +
      0.15 * clamp01(dominance / 1.5)
  );
  const accepted =
    forward.length >= 8 &&
    reverse.length >= 8 &&
    still.length >= 4 &&
    Math.abs(forwardCorrelation) >= MIN_CORRELATION &&
    Math.abs(reverseCorrelation) >= MIN_CORRELATION &&
    correlationsReverse &&
    axisSweepRange >= Math.max(stationaryNoise * 5, 1e-6) &&
    forwardMonotonicity >= 0.65 &&
    reverseMonotonicity >= 0.65 &&
    repeatability >= 0.55 &&
    dominance >= 1.15;

  return {
    axis,
    forwardCorrelation,
    reverseCorrelation,
    forwardMonotonicity,
    reverseMonotonicity,
    stationaryNoise,
    sweepRange: axisSweepRange,
    reversalCount,
    repeatability,
    dominance,
    qualityScore,
    accepted
  };
}

function stageValues(
  samples: readonly CalibrationSample[],
  stage: CalibrationStage,
  axis: ImuAxis
): number[] {
  return samples.filter((sample) => sample.stage === stage).map((sample) => sample[axis]);
}

function sweepRange(samples: readonly CalibrationSample[], axis: ImuAxis): number {
  return Math.max(
    range(stageValues(samples, "left-to-right", axis)),
    range(stageValues(samples, "right-to-left", axis))
  );
}

function pearson(values: readonly number[], progress: readonly number[]): number {
  if (values.length < 2 || values.length !== progress.length) {
    return 0;
  }
  const meanValue = values.reduce((sum, value) => sum + value, 0) / values.length;
  const meanProgress = progress.reduce((sum, value) => sum + value, 0) / progress.length;
  let numerator = 0;
  let valueSquares = 0;
  let progressSquares = 0;
  for (let index = 0; index < values.length; index += 1) {
    const valueDelta = values[index] - meanValue;
    const progressDelta = progress[index] - meanProgress;
    numerator += valueDelta * progressDelta;
    valueSquares += valueDelta * valueDelta;
    progressSquares += progressDelta * progressDelta;
  }
  const denominator = Math.sqrt(valueSquares * progressSquares);
  return denominator > 0 ? numerator / denominator : 0;
}

function monotonicity(values: readonly number[], expectedSign: number): number {
  if (values.length < 2 || expectedSign === 0) {
    return 0;
  }
  let matching = 0;
  let meaningful = 0;
  const deadband = Math.max(range(values) * 0.01, 1e-9);
  for (let index = 1; index < values.length; index += 1) {
    const delta = values[index] - values[index - 1];
    if (Math.abs(delta) <= deadband) {
      continue;
    }
    meaningful += 1;
    if (Math.sign(delta) === expectedSign) {
      matching += 1;
    }
  }
  return meaningful > 0 ? matching / meaningful : 0;
}

function countReversals(values: readonly number[]): number {
  const deadband = Math.max(range(values) * 0.01, 1e-9);
  let previousSign = 0;
  let reversals = 0;
  for (let index = 1; index < values.length; index += 1) {
    const delta = values[index] - values[index - 1];
    if (Math.abs(delta) <= deadband) {
      continue;
    }
    const sign = Math.sign(delta);
    if (previousSign !== 0 && sign !== previousSign) {
      reversals += 1;
    }
    previousSign = sign;
  }
  return reversals;
}

function calculateRepeatability(
  forward: readonly number[],
  reverse: readonly number[],
  axisRange: number
): number {
  if (forward.length < 2 || reverse.length < 2 || axisRange <= 0) {
    return 0;
  }
  const leftError = Math.abs(averageEdge(forward, "start") - averageEdge(reverse, "end"));
  const rightError = Math.abs(averageEdge(forward, "end") - averageEdge(reverse, "start"));
  return clamp01(1 - (leftError + rightError) / (2 * axisRange));
}

function averageEdge(values: readonly number[], edge: "start" | "end"): number {
  const count = Math.max(1, Math.min(3, values.length));
  const slice = edge === "start" ? values.slice(0, count) : values.slice(values.length - count);
  return slice.reduce((sum, value) => sum + value, 0) / slice.length;
}

function range(values: readonly number[]): number {
  return values.length > 0 ? Math.max(...values) - Math.min(...values) : 0;
}

