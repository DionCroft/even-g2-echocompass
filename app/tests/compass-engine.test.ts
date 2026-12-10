import { describe, expect, it } from "vitest";
import { CompassEngine } from "../src/compass/compass-engine";
import { sweepBins, type SweepBin } from "../src/compass/direction-estimator";
import type { ImuReading } from "../src/imu/imu-service";
import type { MotionAnalysis } from "../src/imu/imu-types";
import { makeAudioAnalysis } from "./helpers";

describe("CompassEngine state machine", () => {
  it("moves from boot through microphone startup and room calibration", () => {
    const engine = new CompassEngine();

    expect(engine.getState().phase).toBe("booting");
    engine.beginMicrophoneStartup();
    expect(engine.getState().phase).toBe("starting-microphone");
    engine.microphoneStarted("g2-microphone", "Listening", 0);
    expect(engine.getState().phase).toBe("calibrating-noise");
    calibrateRoom(engine);
    expect(engine.getState().phase).toBe("ready");
  });

  it("uses a safe room-floor fallback when no calibration audio arrives", () => {
    const engine = new CompassEngine();
    engine.microphoneStarted("g2-microphone", "Listening", 0);

    engine.tick(1500);

    expect(engine.getState().phase).toBe("ready");
    expect(engine.getState().statusMessage).toContain("safe fallback");
  });

  it("starts a timed sweep immediately when IMU is unavailable", () => {
    const engine = readyEngine();

    engine.handleSinglePress(2000);
    expect(engine.getState().phase).toBe("scanning");
    expect(engine.getState().scan.method).toBe("timed-sweep");
    expect(engine.getState().scan.progress).toBe(0);
  });

  it("uses guided orientation with IMU and lets a tap force a timed scan", () => {
    const engine = readyEngine();
    engine.setImuStatus("Available");
    engine.handleSinglePress(2000);
    expect(engine.getState().phase).toBe("orienting-left");

    engine.handleSinglePress(2200);

    expect(engine.getState().phase).toBe("scanning");
    expect(engine.getState().scan.method).toBe("timed-sweep");
    expect(engine.getState().statusMessage).toContain("Timed sweep");
  });

  it("offers timed fallback without hanging when guided movement is absent", () => {
    const engine = readyEngine();
    engine.setImuStatus("Available");
    engine.handleSinglePress(2000);

    engine.tick(6000);

    expect(engine.getState().phase).toBe("orienting-left");
    expect(engine.getState().handshake?.timedFallbackAvailable).toBe(true);
    expect(engine.getState().statusMessage).toContain("tap for timed scan");
  });

  it("acknowledges a guided left turn, holds, starts automatically, and discards its temporary axis", () => {
    const engine = readyEngine();
    engine.setImuStatus("Available");
    engine.handleSinglePress(2000);

    for (const timestamp of [2000, 2100, 2200, 2400]) engine.updateImu(reading(timestamp, 0, STILL));
    engine.updateImu(reading(2500, 0.01, SMOOTH));
    engine.updateImu(reading(2600, 0.02, SMOOTH));
    engine.updateImu(reading(2700, 0.03, SMOOTH));
    expect(engine.getState().visual.movementAcknowledged).toBe(true);

    engine.updateImu(reading(2800, 0.045, SMOOTH));
    expect(engine.getState().phase).toBe("left-reached");
    engine.tick(3100);
    expect(engine.getState().phase).toBe("holding-left");
    engine.updateImu(reading(3400, 0.045, STILL));
    engine.updateImu(reading(3700, 0.045, STILL));

    expect(engine.getState().phase).toBe("scanning");
    expect(engine.getState().scan.method).toBe("temporary-axis");
    feedSweep(engine, "left", 3700, 8700);
    engine.tick(8700);
    expect(engine.getState().handshake).toBeNull();
  });

  it("completes a distinct scan with an approximate result", () => {
    const engine = scanningEngine();

    feedSweep(engine, "left");
    engine.tick(8500);

    expect(engine.getState().phase).toBe("result");
    expect(engine.getState().lastScanResult?.direction).toBe("Left");
    expect(engine.getState().lastScanResult?.method).toBe("timed-sweep");
  });

  it("returns no-clear-direction for a diffuse scan", () => {
    const engine = scanningEngine();

    feedSweep(engine, null);
    engine.tick(8500);

    expect(engine.getState().phase).toBe("no-clear-direction");
    expect(engine.getState().lastScanResult?.direction).toBe("No clear direction");
  });

  it("finishes an active scan early on tap with reduced confidence", () => {
    const engine = scanningEngine();
    feedSweep(engine, "far-left", 3500, 4700);

    engine.handleSinglePress(4700);

    expect(engine.getState().phase).toBe("no-clear-direction");
    expect(engine.getState().lastScanResult?.confidence).toBe("Low");
    expect(engine.getState().lastScanResult?.reason).toBe("Sweep incomplete");
  });

  it("cancels an interrupted scan on suspension", () => {
    const engine = scanningEngine();
    feedSweep(engine, "left", 3500, 4300);

    engine.suspend();

    expect(engine.getState().phase).toBe("suspended");
    expect(engine.getState().lastScanResult).toBeNull();
    expect(engine.getState().scan.progress).toBe(0);
  });

  it("shows resuming and returns through calibration rather than reviving a scan", () => {
    const engine = scanningEngine();
    engine.suspend();

    engine.beginResume();
    expect(engine.getState().phase).toBe("resuming");
    engine.completeResume(9000);
    expect(engine.getState().phase).toBe("calibrating-noise");
    expect(engine.getState().scan.progress).toBe(0);
  });

  it("keeps timed sweep usable when IMU is unavailable", () => {
    const engine = scanningEngine();
    engine.setImuStatus("Timed sweep");
    feedSweep(engine, "right");
    engine.tick(8500);

    expect(engine.getState().lastScanResult?.direction).toBe("Right");
    expect(engine.getState().lastScanResult?.method).toBe("timed-sweep");
  });

  it("cycles profile and sensitivity without interrupting a scan", () => {
    const engine = scanningEngine();

    expect(engine.cycleProfile(1, 4000)).toBe("Hum");
    expect(engine.cycleSensitivity(1, 4000)).toBe("High");

    expect(engine.getState().phase).toBe("scanning");
    expect(engine.getState().temporaryNotice).toBe("Sensitivity: High");
    engine.tick(5200);
    expect(engine.getState().temporaryNotice).toBeNull();
  });

  it("uses explicit microphone-unavailable and exit phases", () => {
    const engine = new CompassEngine();
    engine.microphoneUnavailable();
    expect(engine.getState().phase).toBe("microphone-unavailable");
    engine.requestExit();
    expect(engine.getState().phase).toBe("exit-requested");
  });
});

function readyEngine(): CompassEngine {
  const engine = new CompassEngine();
  engine.microphoneStarted("g2-microphone", "Listening", 0);
  calibrateRoom(engine);
  return engine;
}

function scanningEngine(): CompassEngine {
  const engine = readyEngine();
  engine.handleSinglePress(3500);
  return engine;
}

function calibrateRoom(engine: CompassEngine): void {
  engine.processAudioAnalysis(makeAudioAnalysis(0, -60));
  engine.processAudioAnalysis(makeAudioAnalysis(1500, -60));
}

function feedSweep(
  engine: CompassEngine,
  target: SweepBin | null,
  startTime = 3500,
  endTime = 8500
): void {
  for (let index = 0; index < sweepBins.length; index += 1) {
    for (const withinBin of [0.2, 0.5, 0.8]) {
      const timestamp = startTime + ((index + withinBin) / sweepBins.length) * (endTime - startTime);
      const isPeak = sweepBins[index] === target;
      engine.processAudioAnalysis(makeAudioAnalysis(timestamp, isPeak ? -34 : -49));
    }
  }
}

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

function reading(timestamp: number, x: number, motion: MotionAnalysis): ImuReading {
  return { timestamp, x, y: 0, z: 0, motion, calibratedProgress: null };
}
