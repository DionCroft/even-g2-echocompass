export type ImuAxis = "x" | "y" | "z";

export interface RawImuVector {
  readonly x?: number;
  readonly y?: number;
  readonly z?: number;
}

export interface ImuSample {
  readonly timestamp: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export type MotionState = "unknown" | "still" | "moving" | "smooth" | "jerky" | "invalid";

export interface MotionAnalysis {
  readonly state: MotionState;
  readonly motionPresent: boolean;
  readonly motionEnergy: number;
  readonly smoothness: number;
  readonly continuity: number;
  readonly jerkScore: number;
  readonly sampleCount: number;
  readonly sampleRateHz: number | null;
  readonly hint: string;
}

export interface ImuAxisCalibration {
  readonly version: 1;
  readonly axis: ImuAxis;
  readonly polarity: 1 | -1;
  readonly leftReference: number;
  readonly rightReference: number;
  readonly stationaryNoise: number;
  readonly qualityScore: number;
  readonly createdAt: number;
}

export function toFiniteImuSample(raw: RawImuVector, timestamp = Date.now()): ImuSample | null {
  if (
    !Number.isFinite(raw.x) ||
    !Number.isFinite(raw.y) ||
    !Number.isFinite(raw.z) ||
    !Number.isFinite(timestamp)
  ) {
    return null;
  }

  return {
    timestamp,
    x: raw.x as number,
    y: raw.y as number,
    z: raw.z as number
  };
}

