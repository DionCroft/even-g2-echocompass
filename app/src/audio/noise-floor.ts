import type { SensitivityMode } from "../compass/compass-state";
import { clamp } from "../utils/clamp";
import { soundProfiles, type SoundProfile } from "./filter-profiles";
import type { ProfileEnergy } from "./spectrum";

export interface SensitivityThresholds {
  readonly minimumAboveFloorDb: number;
  readonly minimumWinnerAdvantageDb: number;
  readonly minimumValidSamples: number;
}

export const sensitivityThresholds: Record<SensitivityMode, SensitivityThresholds> = {
  Low: {
    minimumAboveFloorDb: 12,
    minimumWinnerAdvantageDb: 5,
    minimumValidSamples: 12
  },
  Normal: {
    minimumAboveFloorDb: 8,
    minimumWinnerAdvantageDb: 4,
    minimumValidSamples: 8
  },
  High: {
    minimumAboveFloorDb: 5,
    minimumWinnerAdvantageDb: 3,
    minimumValidSamples: 6
  }
};

export interface NoiseFloorSnapshot {
  readonly calibrated: boolean;
  readonly calibrating: boolean;
  readonly baselineDbfs: Record<SoundProfile, number>;
  readonly sampleCount: number;
  readonly frozen: boolean;
}

const FALLBACK_DBFS = -72;

export class NoiseFloorEstimator {
  private readonly calibrationSamples = createSampleMap();
  private baselines = createBaselineMap(FALLBACK_DBFS);
  private calibrationStartedAt: number | null = null;
  private calibrated = false;
  private frozen = false;

  constructor(private readonly calibrationDurationMs = 1500) {}

  startCalibration(timestamp: number): void {
    this.calibrationStartedAt = timestamp;
    this.calibrated = false;
    this.frozen = false;
    for (const profile of soundProfiles) {
      this.calibrationSamples[profile] = [];
    }
  }

  addCalibrationSample(
    energies: Record<SoundProfile, ProfileEnergy>,
    timestamp: number
  ): boolean {
    if (this.calibrationStartedAt === null || this.calibrated) {
      return false;
    }

    for (const profile of soundProfiles) {
      const dbfs = energies[profile]?.dbfs;
      if (Number.isFinite(dbfs)) {
        this.calibrationSamples[profile].push(clamp(dbfs, -120, 6));
      }
    }

    if (timestamp - this.calibrationStartedAt >= this.calibrationDurationMs) {
      this.completeCalibration();
      return true;
    }

    return false;
  }

  completeCalibration(): void {
    for (const profile of soundProfiles) {
      const values = this.calibrationSamples[profile];
      this.baselines[profile] = values.length > 0
        ? robustMedian(values)
        : this.baselines[profile] ?? FALLBACK_DBFS;
    }
    this.calibrated = true;
    this.calibrationStartedAt = null;
  }

  ensureCalibrationComplete(timestamp: number): boolean {
    if (
      !this.calibrated &&
      this.calibrationStartedAt !== null &&
      timestamp - this.calibrationStartedAt >= this.calibrationDurationMs
    ) {
      this.completeCalibration();
      return true;
    }
    return false;
  }

  adapt(energies: Record<SoundProfile, ProfileEnergy>): void {
    if (!this.calibrated || this.frozen) {
      return;
    }

    for (const profile of soundProfiles) {
      const current = this.baselines[profile];
      const observed = energies[profile]?.dbfs;
      if (!Number.isFinite(observed)) {
        continue;
      }

      const delta = observed - current;
      if (delta <= 3 && delta >= -18) {
        this.baselines[profile] = current + clamp(delta, -2, 2) * 0.02;
      }
    }
  }

  setFrozen(frozen: boolean): void {
    this.frozen = frozen;
  }

  baselineFor(profile: SoundProfile): number {
    return this.baselines[profile];
  }

  signalAboveFloorDb(profile: SoundProfile, signalDbfs: number): number {
    return Number.isFinite(signalDbfs)
      ? signalDbfs - this.baselineFor(profile)
      : 0;
  }

  relativeLevelPercent(profile: SoundProfile, signalDbfs: number): number {
    return clamp((this.signalAboveFloorDb(profile, signalDbfs) / 30) * 100, 0, 100);
  }

  passesGate(profile: SoundProfile, signalDbfs: number, sensitivity: SensitivityMode): boolean {
    return this.signalAboveFloorDb(profile, signalDbfs) >= sensitivityThresholds[sensitivity].minimumAboveFloorDb;
  }

  snapshot(): NoiseFloorSnapshot {
    return {
      calibrated: this.calibrated,
      calibrating: this.calibrationStartedAt !== null && !this.calibrated,
      baselineDbfs: { ...this.baselines },
      sampleCount: Math.max(...soundProfiles.map((profile) => this.calibrationSamples[profile].length), 0),
      frozen: this.frozen
    };
  }
}

function createSampleMap(): Record<SoundProfile, number[]> {
  return {
    All: [],
    Hum: [],
    Mid: [],
    Beep: []
  };
}

function createBaselineMap(value: number): Record<SoundProfile, number> {
  return Object.fromEntries(soundProfiles.map((profile) => [profile, value])) as Record<SoundProfile, number>;
}

function robustMedian(values: readonly number[]): number {
  const sorted = [...values].sort((left, right) => left - right);
  const trim = sorted.length >= 10 ? Math.floor(sorted.length * 0.1) : 0;
  const trimmed = sorted.slice(trim, sorted.length - trim || sorted.length);
  const middle = Math.floor(trimmed.length / 2);
  return trimmed.length % 2 === 0
    ? (trimmed[middle - 1] + trimmed[middle]) / 2
    : trimmed[middle];
}
