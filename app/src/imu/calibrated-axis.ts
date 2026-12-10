import { clamp01 } from "../utils/clamp";
import type { ImuAxisCalibration, ImuSample } from "./imu-types";

export function calibratedAxisProgress(
  sample: ImuSample,
  calibration: ImuAxisCalibration | null
): number | null {
  if (!calibration || !isValidImuCalibration(calibration)) {
    return null;
  }

  const range = calibration.rightReference - calibration.leftReference;
  if (Math.abs(range) <= Number.EPSILON) {
    return null;
  }

  return clamp01((sample[calibration.axis] - calibration.leftReference) / range);
}

export function isValidImuCalibration(value: unknown): value is ImuAxisCalibration {
  if (!isRecord(value)) {
    return false;
  }

  return (
    value.version === 1 &&
    (value.axis === "x" || value.axis === "y" || value.axis === "z") &&
    (value.polarity === 1 || value.polarity === -1) &&
    Number.isFinite(value.leftReference) &&
    Number.isFinite(value.rightReference) &&
    Math.abs(Number(value.rightReference) - Number(value.leftReference)) > Number.EPSILON &&
    Number.isFinite(value.stationaryNoise) &&
    Number(value.stationaryNoise) >= 0 &&
    Number.isFinite(value.qualityScore) &&
    Number(value.qualityScore) >= 0 &&
    Number(value.qualityScore) <= 1 &&
    Number.isFinite(value.createdAt)
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

