import { describe, expect, it } from "vitest";
import { NoiseFloorEstimator, sensitivityThresholds } from "../src/audio/noise-floor";
import { makeProfileEnergies } from "./helpers";

describe("ambient noise calibration", () => {
  it("uses a stable median room baseline", () => {
    const estimator = calibrate([-61, -60, -59, -60, -60]);

    expect(estimator.baselineFor("All")).toBeCloseTo(-60, 4);
    expect(estimator.snapshot().calibrated).toBe(true);
  });

  it("rejects loud outliers during baseline estimation", () => {
    const estimator = calibrate([-60, -61, -59, -60, -60, -4, -60, -59, -61, -60, -60]);

    expect(estimator.baselineFor("All")).toBeLessThan(-58);
  });

  it("completes with the safe fallback when no samples arrive", () => {
    const estimator = new NoiseFloorEstimator(1500);
    estimator.startCalibration(0);

    expect(estimator.ensureCalibrationComplete(1500)).toBe(true);
    expect(estimator.baselineFor("All")).toBe(-72);
  });

  it("does not rapidly adapt to a loud active source", () => {
    const estimator = calibrate([-60, -60, -60, -60]);
    estimator.adapt(makeProfileEnergies(-20));

    expect(estimator.baselineFor("All")).toBe(-60);
  });

  it("adapts slowly to nearby ambient drift", () => {
    const estimator = calibrate([-60, -60, -60, -60]);
    estimator.adapt(makeProfileEnergies(-58));

    expect(estimator.baselineFor("All")).toBeGreaterThan(-60);
    expect(estimator.baselineFor("All")).toBeLessThan(-59.9);
  });

  it("freezes the baseline during a scan", () => {
    const estimator = calibrate([-60, -60, -60, -60]);
    estimator.setFrozen(true);
    estimator.adapt(makeProfileEnergies(-58));

    expect(estimator.baselineFor("All")).toBe(-60);
    expect(estimator.snapshot().frozen).toBe(true);
  });

  it("applies real sensitivity gates", () => {
    const estimator = calibrate([-60, -60, -60, -60]);

    expect(estimator.passesGate("All", -51, "Low")).toBe(false);
    expect(estimator.passesGate("All", -51, "Normal")).toBe(true);
    expect(estimator.passesGate("All", -54, "High")).toBe(true);
  });

  it("defines progressively more permissive thresholds", () => {
    expect(sensitivityThresholds.Low.minimumAboveFloorDb).toBeGreaterThan(
      sensitivityThresholds.Normal.minimumAboveFloorDb
    );
    expect(sensitivityThresholds.Normal.minimumAboveFloorDb).toBeGreaterThan(
      sensitivityThresholds.High.minimumAboveFloorDb
    );
  });
});

function calibrate(values: readonly number[]): NoiseFloorEstimator {
  const estimator = new NoiseFloorEstimator(1500);
  estimator.startCalibration(0);
  values.forEach((dbfs, index) => {
    estimator.addCalibrationSample(makeProfileEnergies(dbfs), index === values.length - 1 ? 1500 : index * 100);
  });
  return estimator;
}
