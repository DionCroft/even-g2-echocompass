import { clamp01 } from "../utils/clamp";
import type { ImuAxis, ImuSample, MotionAnalysis, RawImuVector } from "./imu-types";

export type SweepHandshakeQuality = "unknown" | "poor" | "fair" | "good";

export interface SweepHandshakeState {
  readonly startedAt: number;
  readonly baseline: RawImuVector | null;
  readonly candidateAxis: ImuAxis | null;
  readonly assumedLeftPolarity: 1 | -1 | null;
  readonly displacement: number;
  readonly turnProgress: number;
  readonly movementDetected: boolean;
  readonly leftReached: boolean;
  readonly stableAtLeft: boolean;
  readonly holdProgress: number;
  readonly reverseMovementDetected: boolean;
  readonly wrongWayDetected: boolean;
  readonly quality: SweepHandshakeQuality;
  readonly baselineReady: boolean;
  readonly timedFallbackAvailable: boolean;
  readonly sweepProgress: number | null;
}

export interface SweepHandshakeOptions {
  readonly baselineDurationMs?: number;
  readonly holdDurationMs?: number;
  readonly noMovementTimeoutMs?: number;
  readonly acknowledgementMs?: number;
}

const DEFAULT_BASELINE_MS = 400;
const DEFAULT_HOLD_MS = 550;
const DEFAULT_NO_MOVEMENT_MS = 4000;
const DEFAULT_ACKNOWLEDGEMENT_MS = 300;
const AXES: readonly ImuAxis[] = ["x", "y", "z"];

/**
 * Learns one useful raw axis and its instructed-left polarity for one scan.
 * Raw SDK axes are treated only as relative values; no yaw or bearing is inferred.
 */
export class SweepHandshake {
  private readonly baselineSamples: ImuSample[] = [];
  private baseline: Record<ImuAxis, number> | null = null;
  private noise: Record<ImuAxis, number> = { x: 0, y: 0, z: 0 };
  private axis: ImuAxis | null = null;
  private polarity: 1 | -1 | null = null;
  private sustainedDirectionCount = 0;
  private lastCandidateSign: 1 | -1 | null = null;
  private movementDetected = false;
  private leftReached = false;
  private leftReference: number | null = null;
  private holdStartedAt: number | null = null;
  private stableAtLeft = false;
  private reverseMovementDetected = false;
  private wrongWayDetected = false;
  private sweepProgress: number | null = null;
  private latest: ImuSample | null = null;
  private quality: SweepHandshakeQuality = "unknown";

  readonly baselineDurationMs: number;
  readonly holdDurationMs: number;
  readonly noMovementTimeoutMs: number;
  readonly acknowledgementMs: number;

  constructor(
    readonly startedAt: number,
    options: SweepHandshakeOptions = {}
  ) {
    this.baselineDurationMs = options.baselineDurationMs ?? DEFAULT_BASELINE_MS;
    this.holdDurationMs = options.holdDurationMs ?? DEFAULT_HOLD_MS;
    this.noMovementTimeoutMs = options.noMovementTimeoutMs ?? DEFAULT_NO_MOVEMENT_MS;
    this.acknowledgementMs = options.acknowledgementMs ?? DEFAULT_ACKNOWLEDGEMENT_MS;
  }

  updateOrientation(sample: ImuSample, motion: MotionAnalysis): SweepHandshakeState {
    this.latest = sample;
    if (!this.baseline) {
      this.addBaselineSample(sample);
      return this.snapshot(sample.timestamp);
    }

    const candidate = this.selectCandidate(sample);
    const movementThreshold = this.movementThreshold(candidate.axis);
    const sign = signedUnit(candidate.displacement);
    const smoothEnough = isSustainedMotion(motion);

    if (!this.axis && Math.abs(candidate.displacement) >= movementThreshold && smoothEnough) {
      if (this.lastCandidateSign === sign) {
        this.sustainedDirectionCount += 1;
      } else {
        this.lastCandidateSign = sign;
        this.sustainedDirectionCount = 1;
      }
      if (this.sustainedDirectionCount >= 3) {
        this.axis = candidate.axis;
        this.polarity = sign;
        this.movementDetected = true;
        this.quality = motion.state === "smooth" ? "good" : "fair";
      }
    }

    if (this.axis && this.polarity) {
      const displacement = this.displacementAlongTemporaryAxis(sample);
      const progress = clamp01(displacement / this.leftReachThreshold(this.axis));
      if (progress >= 1 && smoothEnough) {
        this.leftReached = true;
        this.leftReference = sample[this.axis];
      }
    }

    return this.snapshot(sample.timestamp);
  }

  beginHold(now: number): void {
    if (!this.leftReached || !this.axis || !this.latest) {
      return;
    }
    this.leftReference = this.latest[this.axis];
    this.holdStartedAt = now;
    this.stableAtLeft = false;
  }

  updateHold(sample: ImuSample, motion: MotionAnalysis): SweepHandshakeState {
    this.latest = sample;
    if (!this.axis || this.leftReference === null || this.holdStartedAt === null) {
      return this.snapshot(sample.timestamp);
    }

    const drift = Math.abs(sample[this.axis] - this.leftReference);
    const allowedDrift = Math.max(this.noise[this.axis] * 5, this.movementThreshold(this.axis) * 1.5);
    const movedAway = drift > allowedDrift || motion.state === "jerky";
    if (movedAway) {
      this.leftReached = false;
      this.stableAtLeft = false;
      this.holdStartedAt = null;
      return this.updateOrientation(sample, motion);
    }

    if (sample.timestamp - this.holdStartedAt >= this.holdDurationMs) {
      this.stableAtLeft = true;
      this.quality = this.quality === "unknown" ? "fair" : this.quality;
    }
    return this.snapshot(sample.timestamp);
  }

  beginRightSweep(): void {
    this.reverseMovementDetected = false;
    this.wrongWayDetected = false;
    this.sweepProgress = this.isUsable ? 0 : null;
  }

  updateRightSweep(sample: ImuSample, motion: MotionAnalysis): SweepHandshakeState {
    this.latest = sample;
    if (!this.isUsable || !this.axis || !this.polarity || this.leftReference === null) {
      this.sweepProgress = null;
      return this.snapshot(sample.timestamp);
    }

    const fromLeft = (sample[this.axis] - this.leftReference) * this.polarity;
    const threshold = this.movementThreshold(this.axis) * 1.5;
    if (fromLeft <= -threshold && isSustainedMotion(motion)) {
      this.reverseMovementDetected = true;
      this.wrongWayDetected = false;
    } else if (fromLeft >= threshold && isSustainedMotion(motion)) {
      this.wrongWayDetected = true;
      this.reverseMovementDetected = false;
    }

    const travelRange = Math.max(
      this.leftReachThreshold(this.axis) * 2,
      Math.abs((this.baseline?.[this.axis] ?? this.leftReference) - this.leftReference) * 2
    );
    this.sweepProgress = clamp01(-fromLeft / Math.max(travelRange, Number.EPSILON));
    return this.snapshot(sample.timestamp);
  }

  snapshot(now = this.latest?.timestamp ?? this.startedAt): SweepHandshakeState {
    const displacement = this.latest ? this.displacementAlongTemporaryAxis(this.latest) : 0;
    const turnProgress = this.axis
      ? clamp01(displacement / this.leftReachThreshold(this.axis))
      : 0;
    const holdProgress = this.holdStartedAt === null
      ? 0
      : clamp01((now - this.holdStartedAt) / this.holdDurationMs);
    const timedFallbackAvailable = now - this.startedAt >= this.noMovementTimeoutMs && !this.movementDetected;

    return Object.freeze({
      startedAt: this.startedAt,
      baseline: this.baseline ? Object.freeze({ ...this.baseline }) : null,
      candidateAxis: this.axis,
      assumedLeftPolarity: this.polarity,
      displacement,
      turnProgress,
      movementDetected: this.movementDetected,
      leftReached: this.leftReached,
      stableAtLeft: this.stableAtLeft,
      holdProgress,
      reverseMovementDetected: this.reverseMovementDetected,
      wrongWayDetected: this.wrongWayDetected,
      quality: timedFallbackAvailable && this.quality === "unknown" ? "poor" : this.quality,
      baselineReady: this.baseline !== null,
      timedFallbackAvailable,
      sweepProgress: this.sweepProgress
    });
  }

  get isUsable(): boolean {
    return Boolean(this.axis && this.polarity && (this.quality === "fair" || this.quality === "good"));
  }

  private addBaselineSample(sample: ImuSample): void {
    this.baselineSamples.push(sample);
    const elapsed = sample.timestamp - this.startedAt;
    if (elapsed < this.baselineDurationMs || this.baselineSamples.length < 4) {
      return;
    }
    this.baseline = {
      x: average(this.baselineSamples.map((entry) => entry.x)),
      y: average(this.baselineSamples.map((entry) => entry.y)),
      z: average(this.baselineSamples.map((entry) => entry.z))
    };
    this.noise = {
      x: robustRange(this.baselineSamples.map((entry) => entry.x)),
      y: robustRange(this.baselineSamples.map((entry) => entry.y)),
      z: robustRange(this.baselineSamples.map((entry) => entry.z))
    };
  }

  private selectCandidate(sample: ImuSample): { axis: ImuAxis; displacement: number } {
    const baseline = this.baseline ?? { x: sample.x, y: sample.y, z: sample.z };
    return AXES
      .map((axis) => ({ axis, displacement: sample[axis] - baseline[axis] }))
      .sort((left, right) =>
        normalizedChange(right.displacement, this.noise[right.axis]) -
        normalizedChange(left.displacement, this.noise[left.axis])
      )[0];
  }

  private displacementAlongTemporaryAxis(sample: ImuSample): number {
    if (!this.axis || !this.polarity || !this.baseline) {
      return 0;
    }
    return (sample[this.axis] - this.baseline[this.axis]) * this.polarity;
  }

  private movementThreshold(axis: ImuAxis): number {
    return Math.max(this.noise[axis] * 6, 0.0025);
  }

  private leftReachThreshold(axis: ImuAxis): number {
    return Math.max(this.noise[axis] * 24, this.movementThreshold(axis) * 8, 0.04);
  }
}

function isSustainedMotion(motion: MotionAnalysis): boolean {
  if (!motion.motionPresent || motion.state === "jerky" || motion.state === "invalid") {
    return false;
  }
  return motion.sampleCount < 5 || (motion.continuity >= 0.35 && motion.smoothness >= 0.2);
}

function signedUnit(value: number): 1 | -1 {
  return value < 0 ? -1 : 1;
}

function average(values: readonly number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length);
}

function robustRange(values: readonly number[]): number {
  if (values.length < 2) {
    return 0;
  }
  const sorted = [...values].sort((left, right) => left - right);
  const low = sorted[Math.floor((sorted.length - 1) * 0.1)];
  const high = sorted[Math.ceil((sorted.length - 1) * 0.9)];
  return Math.max(0, high - low);
}

function normalizedChange(displacement: number, noise: number): number {
  return Math.abs(displacement) / Math.max(noise * 2, 0.001);
}
