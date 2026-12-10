import { describe, expect, it } from "vitest";
import type { MotionAnalysis } from "../src/imu/imu-types";
import {
  assignSampleToBin,
  estimateDirection,
  sweepBins,
  type ScanSample,
  type SweepBin
} from "../src/compass/direction-estimator";

const DURATION_MS = 5000;

describe("direction estimator", () => {
  it.each([
    ["far-left", "Far left"],
    ["left", "Left"],
    ["slight-left", "Slight left"],
    ["centre", "Centre"],
    ["slight-right", "Slight right"],
    ["right", "Right"],
    ["far-right", "Far right"]
  ] as const)("maps a robust %s peak to %s", (bin, expected) => {
    const result = estimateDirection(sweepWithPeak(bin), baseOptions());

    expect(result.direction).toBe(expected);
    expect(result.method).toBe("timed-sweep");
    expect(result.validSampleCount).toBe(27);
  });

  it("returns no clear direction for uniform sound", () => {
    const result = estimateDirection(sweepWithPeak(null, 35, 35), baseOptions());

    expect(result.direction).toBe("No clear direction");
    expect(result.reason).toBe("Source too diffuse");
  });

  it("rejects samples below the selected sensitivity gate", () => {
    const samples = sweepWithPeak("right").map((sample) => ({ ...sample, signalAboveNoiseDb: 4 }));
    const result = estimateDirection(samples, baseOptions());

    expect(result.direction).toBe("No clear direction");
    expect(result.reason).toBe("Signal too quiet");
    expect(result.validSampleCount).toBe(0);
    expect(result.rejectedSampleCount).toBe(samples.length);
  });

  it("does not let one isolated spike decide the result", () => {
    const samples = sweepWithPeak(null, 18, 18).filter((sample) =>
      assignSampleToBin(sample, 0, DURATION_MS) !== "right"
    );
    samples.push(sampleAtBin("right", 0.5, 100, 24));
    const result = estimateDirection(samples, baseOptions());

    expect(result.direction).toBe("No clear direction");
    expect(result.reason).toBe("Isolated sound spike");
  });

  it("smooths energy shared by neighbouring bins", () => {
    const samples = sweepWithPeak("left", 88, 20).map((sample) =>
      assignSampleToBin(sample, 0, DURATION_MS) === "slight-left"
        ? { ...sample, levelPercent: 82, signalAboveNoiseDb: 21 }
        : sample
    );
    const result = estimateDirection(samples, baseOptions());

    expect(["Left", "Slight left"]).toContain(result.direction);
    expect(result.direction).not.toBe("No clear direction");
  });

  it("compares the winner with a non-adjacent runner-up", () => {
    const samples = sweepWithPeak("left", 70, 20).map((sample) =>
      assignSampleToBin(sample, 0, DURATION_MS) === "right"
        ? { ...sample, levelPercent: 69, signalAboveNoiseDb: 20 }
        : sample
    );
    const result = estimateDirection(samples, baseOptions());

    expect(result.direction).toBe("No clear direction");
    expect(result.reason).toBe("Not enough contrast");
  });

  it("lowers confidence for an incomplete early finish", () => {
    const samples = sweepWithPeak("left").filter((sample) => sample.timestamp <= 3000);
    const result = estimateDirection(samples, {
      ...baseOptions(),
      scanEndTime: 3000,
      finishedEarly: true
    });

    expect(result.completeness).toBeCloseTo(0.6);
    expect(result.confidence).not.toBe("High");
  });

  it("rejects a severely incomplete sweep", () => {
    const result = estimateDirection(sweepWithPeak("far-left"), {
      ...baseOptions(),
      scanEndTime: 1500
    });

    expect(result.direction).toBe("No clear direction");
    expect(result.reason).toBe("Sweep incomplete");
  });

  it("marks substantial clipping as poor quality", () => {
    const samples = sweepWithPeak("centre").map((sample, index) => ({
      ...sample,
      clipRatio: index < 8 ? 0.1 : 0
    }));
    const result = estimateDirection(samples, baseOptions());

    expect(result.direction).toBe("Centre");
    expect(result.quality).toBe("Poor");
  });

  it("rejects scans dominated by clipping", () => {
    const samples = sweepWithPeak("centre").map((sample, index) => ({
      ...sample,
      clipRatio: index < 14 ? 0.1 : 0
    }));
    const result = estimateDirection(samples, baseOptions());

    expect(result.direction).toBe("No clear direction");
    expect(result.reason).toBe("Audio clipping");
  });

  it("rejects a complete timed sweep when motion reports no movement", () => {
    const motion = motionState("still", false);
    const result = estimateDirection(
      sweepWithPeak("right").map((sample) => ({ ...sample, motion })),
      baseOptions()
    );

    expect(result.direction).toBe("No clear direction");
    expect(result.reason).toBe("Sweep incomplete");
  });

  it("rejects excessive motion jerk", () => {
    const motion = { ...motionState("jerky", true), jerkScore: 12, smoothness: 0.1 };
    const result = estimateDirection(
      sweepWithPeak("right").map((sample) => ({ ...sample, motion })),
      baseOptions()
    );

    expect(result.direction).toBe("No clear direction");
    expect(result.reason).toBe("Too much sudden movement");
  });

  it("uses calibrated-axis only when enough samples have calibrated progress", () => {
    const samples = sweepWithPeak("far-right").map((sample) => ({
      ...sample,
      calibratedProgress: sample.timestamp / DURATION_MS
    }));
    const result = estimateDirection(samples, baseOptions());

    expect(result.method).toBe("calibrated-axis");
    expect(result.direction).toBe("Far right");
  });

  it("rejects an IMU scan when sound changes repeatedly without position changes", () => {
    const samples = sweepWithPeak("right").map((sample) => ({
      ...sample,
      calibratedProgress: sample.timestamp / DURATION_MS
    }));
    const result = estimateDirection(samples, {
      ...baseOptions(),
      preferredMethod: "temporary-axis",
      evidence: {
        observedSampleCount: 12,
        movementLinkedSamples: 1,
        duplicatePositionSamples: 2,
        stationarySoundChanges: 4
      }
    });

    expect(result.direction).toBe("No clear direction");
    expect(result.reason).toBe("Not enough movement-linked samples");
  });

  it("assigns exact sweep endpoints to the first and last bins", () => {
    expect(assignSampleToBin(rawSample(0, 20, 10), 0, DURATION_MS)).toBe("far-left");
    expect(assignSampleToBin(rawSample(DURATION_MS, 20, 10), 0, DURATION_MS)).toBe("far-right");
  });
});

function baseOptions() {
  return {
    sensitivity: "Normal" as const,
    profile: "All" as const,
    scanStartTime: 0,
    scanEndTime: DURATION_MS,
    scanDurationMs: DURATION_MS
  };
}

function sweepWithPeak(
  target: SweepBin | null,
  peakLevel = 90,
  backgroundLevel = 20
): ScanSample[] {
  return sweepBins.flatMap((bin) =>
    [0.2, 0.5, 0.8].map((withinBin) => {
      const isPeak = bin === target;
      return sampleAtBin(
        bin,
        withinBin,
        isPeak ? peakLevel : backgroundLevel,
        isPeak ? 24 : 10
      );
    })
  );
}

function sampleAtBin(
  bin: SweepBin,
  withinBin: number,
  levelPercent: number,
  signalAboveNoiseDb: number
): ScanSample {
  const index = sweepBins.indexOf(bin);
  const progress = (index + withinBin) / sweepBins.length;
  return rawSample(progress * DURATION_MS, levelPercent, signalAboveNoiseDb);
}

function rawSample(timestamp: number, levelPercent: number, signalAboveNoiseDb: number): ScanSample {
  return {
    timestamp,
    levelPercent,
    signalAboveNoiseDb,
    clipRatio: 0,
    dominantFrequency: 1000,
    band: "Mid"
  };
}

function motionState(state: MotionAnalysis["state"], motionPresent: boolean): MotionAnalysis {
  return {
    state,
    motionPresent,
    motionEnergy: motionPresent ? 50 : 0,
    smoothness: state === "smooth" ? 0.9 : 0.4,
    continuity: motionPresent ? 0.8 : 0,
    jerkScore: state === "jerky" ? 10 : 1,
    sampleCount: 20,
    sampleRateHz: 20,
    hint: "test"
  };
}
