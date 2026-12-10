import { describe, expect, it } from "vitest";
import { calibratedAxisProgress } from "../src/imu/calibrated-axis";
import {
  evaluateCalibration,
  type CalibrationSample,
  type CalibrationStage
} from "../src/imu/calibration-quality";

type AxisPattern = (progress: number, stage: CalibrationStage, index: number) => [number, number, number];

function calibrationSamples(pattern: AxisPattern): CalibrationSample[] {
  const samples: CalibrationSample[] = [];
  const stages: readonly CalibrationStage[] = ["still", "left-to-right", "right-to-left"];
  let timestamp = 0;
  for (const stage of stages) {
    const count = stage === "still" ? 8 : 12;
    for (let index = 0; index < count; index += 1) {
      const progress = index / (count - 1);
      const [x, y, z] = pattern(progress, stage, index);
      samples.push({ timestamp, x, y, z, stage, progress });
      timestamp += 100;
    }
  }
  return samples;
}

function cleanAxis(axis: "x" | "y" | "z", reversed = false): CalibrationSample[] {
  return calibrationSamples((progress, stage, index) => {
    const tiny = (index % 2) * 0.0001;
    const forward = reversed ? 1 - 2 * progress : -1 + 2 * progress;
    const reverse = reversed ? -1 + 2 * progress : 1 - 2 * progress;
    const value = stage === "still" ? tiny : stage === "left-to-right" ? forward : reverse;
    const vector: [number, number, number] = [tiny, tiny * 0.5, -tiny];
    vector[axis === "x" ? 0 : axis === "y" ? 1 : 2] = value;
    return vector;
  });
}

describe("deliberate IMU axis calibration", () => {
  it("accepts a clean synthetic x-axis calibration", () => {
    const result = evaluateCalibration(cleanAxis("x"), 1234);
    expect(result.accepted).toBe(true);
    expect(result.calibration?.axis).toBe("x");
    expect(result.calibration?.polarity).toBe(1);
  });

  it("identifies reversed polarity", () => {
    const result = evaluateCalibration(cleanAxis("x", true));
    expect(result.accepted).toBe(true);
    expect(result.calibration?.polarity).toBe(-1);
  });

  it("fails when stationary noise is comparable to the sweep", () => {
    const result = evaluateCalibration(calibrationSamples((progress, stage) => {
      const x = stage === "still" ? progress * 1.5 : stage === "left-to-right" ? -1 + 2 * progress : 1 - 2 * progress;
      return [x, 0, 0];
    }));
    expect(result.accepted).toBe(false);
  });

  it("fails a non-monotonic sweep", () => {
    const result = evaluateCalibration(calibrationSamples((progress, stage, index) => {
      const x = stage === "still" ? 0 : (index % 2 === 0 ? -1 : 1) * (0.4 + progress);
      return [x, 0, 0];
    }));
    expect(result.accepted).toBe(false);
  });

  it("fails when two axes conflict with equal sweep ranges", () => {
    const result = evaluateCalibration(calibrationSamples((progress, stage) => {
      const value = stage === "still" ? 0 : stage === "left-to-right" ? -1 + 2 * progress : 1 - 2 * progress;
      return [value, value, 0];
    }));
    expect(result.accepted).toBe(false);
  });

  it("maps a validated raw axis to bounded scan progress", () => {
    const calibration = evaluateCalibration(cleanAxis("z")).calibration;
    expect(calibratedAxisProgress({ timestamp: 0, x: 0, y: 0, z: -1 }, calibration)).toBeCloseTo(0, 2);
    expect(calibratedAxisProgress({ timestamp: 1, x: 0, y: 0, z: 0 }, calibration)).toBeCloseTo(0.5, 1);
    expect(calibratedAxisProgress({ timestamp: 2, x: 0, y: 0, z: 3 }, calibration)).toBe(1);
  });
});
