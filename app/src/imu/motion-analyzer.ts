import { clamp, clamp01 } from "../utils/clamp";
import type { ImuSample, MotionAnalysis } from "./imu-types";

const WINDOW_SIZE = 40;
const MIN_RELATIVE_CHANGE = 1e-7;

export class MotionAnalyzer {
  private previous: ImuSample | null = null;
  private readonly deltas: number[] = [];
  private readonly timestamps: number[] = [];

  reset(): void {
    this.previous = null;
    this.deltas.length = 0;
    this.timestamps.length = 0;
  }

  update(sample: ImuSample): MotionAnalysis {
    if (this.previous) {
      const delta = Math.hypot(
        sample.x - this.previous.x,
        sample.y - this.previous.y,
        sample.z - this.previous.z
      );
      if (Number.isFinite(delta)) {
        this.deltas.push(delta);
        this.timestamps.push(sample.timestamp);
        trimTo(this.deltas, WINDOW_SIZE);
        trimTo(this.timestamps, WINDOW_SIZE);
      }
    }

    this.previous = sample;
    return this.snapshot();
  }

  invalid(): MotionAnalysis {
    return {
      ...this.snapshot(),
      state: "invalid",
      hint: "IMU sample ignored"
    };
  }

  snapshot(): MotionAnalysis {
    if (this.deltas.length < 2) {
      return emptyMotion("unknown", this.deltas.length + (this.previous ? 1 : 0));
    }

    const sorted = [...this.deltas].sort((left, right) => left - right);
    const median = percentile(sorted, 0.5);
    const upper = percentile(sorted, 0.9);
    const mean = this.deltas.reduce((sum, value) => sum + value, 0) / this.deltas.length;
    const scale = Math.max(upper, MIN_RELATIVE_CHANGE);
    const activeThreshold = Math.max(median * 0.3, MIN_RELATIVE_CHANGE);
    const activeCount = this.deltas.filter((value) => value > activeThreshold).length;
    const continuity = activeCount / this.deltas.length;
    const variance = this.deltas.reduce((sum, value) => sum + (value - mean) ** 2, 0) / this.deltas.length;
    const coefficientOfVariation = Math.sqrt(variance) / Math.max(mean, MIN_RELATIVE_CHANGE);
    const smoothness = clamp01(1 - coefficientOfVariation / 2);
    const jerkScore = upper / Math.max(median, MIN_RELATIVE_CHANGE);
    const motionPresent = mean > MIN_RELATIVE_CHANGE * 4;
    const sampleRateHz = estimateSampleRate(this.timestamps);

    let state: MotionAnalysis["state"] = "moving";
    let hint = "Keep moving";

    if (!motionPresent) {
      state = "still";
      hint = "Start turning";
    } else if (jerkScore > 7 || smoothness < 0.25) {
      state = "jerky";
      hint = "Move more slowly";
    } else if (continuity >= 0.65 && smoothness >= 0.45) {
      state = "smooth";
      hint = "Motion smooth";
    }

    return {
      state,
      motionPresent,
      motionEnergy: clamp((mean / scale) * 100, 0, 100),
      smoothness,
      continuity,
      jerkScore,
      sampleCount: this.deltas.length + 1,
      sampleRateHz,
      hint
    };
  }
}

function emptyMotion(state: MotionAnalysis["state"], sampleCount: number): MotionAnalysis {
  return {
    state,
    motionPresent: false,
    motionEnergy: 0,
    smoothness: 0,
    continuity: 0,
    jerkScore: 0,
    sampleCount,
    sampleRateHz: null,
    hint: "IMU checking"
  };
}

function percentile(sorted: readonly number[], fraction: number): number {
  if (sorted.length === 0) {
    return 0;
  }
  const index = clamp(Math.round((sorted.length - 1) * fraction), 0, sorted.length - 1);
  return sorted[index];
}

function estimateSampleRate(timestamps: readonly number[]): number | null {
  if (timestamps.length < 2) {
    return null;
  }
  const duration = timestamps[timestamps.length - 1] - timestamps[0];
  return duration > 0 ? ((timestamps.length - 1) * 1000) / duration : null;
}

function trimTo(values: unknown[], maximum: number): void {
  if (values.length > maximum) {
    values.splice(0, values.length - maximum);
  }
}

