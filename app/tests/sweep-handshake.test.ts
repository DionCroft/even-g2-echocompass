import { describe, expect, it } from "vitest";
import type { ImuSample, MotionAnalysis } from "../src/imu/imu-types";
import { SweepHandshake } from "../src/imu/sweep-handshake";

const STILL: MotionAnalysis = {
  state: "still",
  motionPresent: false,
  motionEnergy: 0,
  smoothness: 1,
  continuity: 1,
  jerkScore: 0,
  sampleCount: 8,
  sampleRateHz: 20,
  hint: "Still"
};

const SMOOTH: MotionAnalysis = {
  ...STILL,
  state: "smooth",
  motionPresent: true,
  motionEnergy: 0.04,
  hint: "Smooth movement"
};

const JERKY: MotionAnalysis = {
  ...SMOOTH,
  state: "jerky",
  smoothness: 0.05,
  jerkScore: 1,
  hint: "Jerky movement"
};

describe("temporary sweep handshake", () => {
  it("collects a baseline and ignores tiny movement", () => {
    const handshake = baselineHandshake();

    const state = handshake.updateOrientation(sample(500, 0.001), SMOOTH);

    expect(state.baselineReady).toBe(true);
    expect(state.movementDetected).toBe(false);
    expect(state.candidateAxis).toBeNull();
    expect(state.turnProgress).toBe(0);
  });

  it("acknowledges sustained movement, then reaches but does not skip the hold", () => {
    const handshake = orientedHandshake();
    const partial = handshake.snapshot(700);

    expect(partial.candidateAxis).toBe("x");
    expect(partial.assumedLeftPolarity).toBe(1);
    expect(partial.movementDetected).toBe(true);
    expect(partial.turnProgress).toBeGreaterThan(0);
    expect(partial.turnProgress).toBeLessThan(1);
    expect(partial.leftReached).toBe(false);

    const reached = handshake.updateOrientation(sample(800, 0.045), SMOOTH);
    expect(reached.leftReached).toBe(true);
    expect(reached.stableAtLeft).toBe(false);

    handshake.beginHold(800);
    expect(handshake.updateHold(sample(1100, 0.045), STILL).stableAtLeft).toBe(false);
    const held = handshake.updateHold(sample(1400, 0.045), STILL);
    expect(held.holdProgress).toBe(1);
    expect(held.stableAtLeft).toBe(true);
  });

  it("returns to orientation when the user moves during the hold", () => {
    const handshake = reachedHandshake();
    handshake.beginHold(800);

    const state = handshake.updateHold(sample(900, 0.07), JERKY);

    expect(state.leftReached).toBe(false);
    expect(state.stableAtLeft).toBe(false);
    expect(state.holdProgress).toBe(0);
  });

  it("distinguishes correct reversal from continued wrong-way motion", () => {
    const handshake = reachedHandshake();
    handshake.beginRightSweep();

    const correct = handshake.updateRightSweep(sample(900, 0.03), SMOOTH);
    expect(correct.reverseMovementDetected).toBe(true);
    expect(correct.wrongWayDetected).toBe(false);
    expect(correct.sweepProgress).toBeGreaterThan(0);

    const wrong = handshake.updateRightSweep(sample(1000, 0.065), SMOOTH);
    expect(wrong.reverseMovementDetected).toBe(false);
    expect(wrong.wrongWayDetected).toBe(true);

    const corrected = handshake.updateRightSweep(sample(1100, 0.025), SMOOTH);
    expect(corrected.reverseMovementDetected).toBe(true);
    expect(corrected.wrongWayDetected).toBe(false);
  });

  it("offers a bounded timed fallback and never persists an axis between scans", () => {
    const first = baselineHandshake();
    const fallback = first.snapshot(4000);
    const second = new SweepHandshake(5000);

    expect(fallback.timedFallbackAvailable).toBe(true);
    expect(fallback.quality).toBe("poor");
    expect(second.snapshot().candidateAxis).toBeNull();
    expect(second.snapshot().assumedLeftPolarity).toBeNull();
  });
});

function sample(timestamp: number, x: number, y = 0, z = 0): ImuSample {
  return { timestamp, x, y, z };
}

function baselineHandshake(): SweepHandshake {
  const handshake = new SweepHandshake(0);
  for (const timestamp of [0, 100, 200, 400]) {
    handshake.updateOrientation(sample(timestamp, 0), STILL);
  }
  return handshake;
}

function orientedHandshake(): SweepHandshake {
  const handshake = baselineHandshake();
  handshake.updateOrientation(sample(500, 0.01), SMOOTH);
  handshake.updateOrientation(sample(600, 0.02), SMOOTH);
  handshake.updateOrientation(sample(700, 0.03), SMOOTH);
  return handshake;
}

function reachedHandshake(): SweepHandshake {
  const handshake = orientedHandshake();
  handshake.updateOrientation(sample(800, 0.045), SMOOTH);
  return handshake;
}
