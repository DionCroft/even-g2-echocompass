import { describe, expect, it } from "vitest";
import { MotionAnalyzer } from "../src/imu/motion-analyzer";
import { createSimulatedMotion } from "../src/imu/simulated-motion";
import { toFiniteImuSample } from "../src/imu/imu-types";

function analyze(preset: Parameters<typeof createSimulatedMotion>[0]) {
  const analyzer = new MotionAnalyzer();
  for (const sample of createSimulatedMotion(preset)) {
    if (sample) {
      analyzer.update(sample);
    }
  }
  return analyzer.snapshot();
}

describe("raw IMU motion analysis", () => {
  it("classifies a stationary sequence without inventing a heading", () => {
    const result = analyze("no-movement");
    expect(result.state).toBe("still");
    expect(result.motionPresent).toBe(false);
  });

  it("recognises a smooth sweep", () => {
    const result = analyze("smooth-sweep");
    expect(result.state).toBe("smooth");
    expect(result.continuity).toBeGreaterThan(0.9);
  });

  it("flags excessive jerk", () => {
    const result = analyze("jerky-sweep");
    expect(result.state).toBe("jerky");
    expect(result.hint).toBe("Move more slowly");
  });

  it("estimates a sample rate from timestamps", () => {
    expect(analyze("smooth-sweep").sampleRateHz).toBeCloseTo(10, 1);
  });

  it("rejects non-finite raw values", () => {
    expect(toFiniteImuSample({ x: 1, y: Number.NaN, z: 3 })).toBeNull();
    expect(toFiniteImuSample({ x: 1, y: 2 })).toBeNull();
  });

  it("resets accumulated motion state", () => {
    const analyzer = new MotionAnalyzer();
    analyzer.update({ timestamp: 0, x: 0, y: 0, z: 0 });
    analyzer.update({ timestamp: 100, x: 1, y: 0, z: 0 });
    analyzer.reset();
    expect(analyzer.snapshot().state).toBe("unknown");
    expect(analyzer.snapshot().sampleCount).toBe(0);
  });

  it("returns an explicit invalid diagnostic", () => {
    expect(new MotionAnalyzer().invalid().state).toBe("invalid");
  });
});
