import type { SensitivityMode } from "../compass/compass-state";
import { clamp } from "../utils/clamp";
import { classifyNoiseState, type NoiseState } from "./frequency-bands";

export interface LoudnessAnalysis {
  readonly rms: number;
  readonly dbfs: number;
  readonly levelPercent: number;
  readonly peak: number;
  readonly noiseState: NoiseState;
  readonly dcOffset: number;
  readonly clipped: boolean;
  readonly clipRatio: number;
}

export interface LoudnessOptions {
  readonly sensitivity?: SensitivityMode;
}

const sensitivityFloors: Record<SensitivityMode, number> = {
  Low: -44,
  Normal: -54,
  High: -64
};

const sensitivityScanMinimums: Record<SensitivityMode, number> = {
  Low: 24,
  Normal: 13,
  High: 7
};

export function analyzeLoudness(samples: ArrayLike<number>, options: LoudnessOptions = {}): LoudnessAnalysis {
  const sensitivity = options.sensitivity ?? "Normal";

  if (samples.length === 0) {
    return {
      rms: 0,
      dbfs: -120,
      levelPercent: 0,
      peak: 0,
      noiseState: "Quiet",
      dcOffset: 0,
      clipped: false,
      clipRatio: 0
    };
  }

  let dcOffset = 0;
  for (let i = 0; i < samples.length; i += 1) {
    dcOffset += clamp(Number(samples[i]) || 0, -1, 1);
  }
  dcOffset /= samples.length;

  let sumSquares = 0;
  let peak = 0;
  let clippedSamples = 0;

  for (let i = 0; i < samples.length; i += 1) {
    const original = clamp(Number(samples[i]) || 0, -1, 1);
    const sample = clamp(original - dcOffset, -1, 1);
    sumSquares += sample * sample;
    peak = Math.max(peak, Math.abs(sample));
    if (Math.abs(original) >= 0.999) {
      clippedSamples += 1;
    }
  }

  const rms = Math.sqrt(sumSquares / samples.length);
  const dbfs = rms > 0 ? 20 * Math.log10(rms) : -120;
  const floorDb = sensitivityFloors[sensitivity];
  const ceilingDb = -6;
  const levelPercent = clamp(((dbfs - floorDb) / (ceilingDb - floorDb)) * 100, 0, 100);

  return {
    rms,
    dbfs,
    levelPercent,
    peak,
    noiseState: classifyNoiseState(levelPercent),
    dcOffset,
    clipped: clippedSamples > 0,
    clipRatio: clippedSamples / samples.length
  };
}

export function minimumScanLevelForSensitivity(sensitivity: SensitivityMode): number {
  return sensitivityScanMinimums[sensitivity];
}
