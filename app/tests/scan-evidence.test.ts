import { describe, expect, it } from "vitest";
import { ScanSession } from "../src/compass/scan-session";
import { makeAudioAnalysis } from "./helpers";

describe("scan evidence memory", () => {
  it("remembers the raw IMU and sound deltas for movement-linked observations", () => {
    const session = temporaryAxisSession();

    add(session, 0, 0.01, 0, 12, 24);
    add(session, 1000, 0.03, 0.2, 15, 38);

    expect(session.sampleCount).toBe(2);
    expect(session.evidenceState).toMatchObject({
      axis: "x",
      lastImuPosition: 0.03,
      sweepProgress: 0.2,
      progressDelta: 0.2,
      signalAboveFloorDb: 15,
      signalDeltaDb: 3,
      soundTrend: "rising",
      observedSampleCount: 2,
      movementLinkedSamples: 1,
      lastSampleAccepted: true
    });
    expect(session.evidenceState.imuDelta).toBeCloseTo(0.02);
  });

  it("does not let stationary sound changes become fresh directional evidence", () => {
    const session = temporaryAxisSession();

    add(session, 0, 0.01, 0, 12, 24);
    add(session, 1000, 0.0105, 0.002, 17, 48);

    expect(session.sampleCount).toBe(1);
    expect(session.rejectedCount).toBe(1);
    expect(session.evidenceState).toMatchObject({
      stationarySoundChanges: 1,
      duplicatePositionSamples: 0,
      soundTrend: "rising",
      lastSampleAccepted: false
    });
  });

  it("keeps timed sweep fallback independent of raw IMU movement", () => {
    const session = new ScanSession({
      startedAt: 0,
      durationMs: 5000,
      sensitivity: "Normal",
      profile: "All",
      method: "timed-sweep"
    });

    add(session, 0, 0.01, null, 12, 24);
    add(session, 1000, 0.01, null, 18, 48);

    expect(session.sampleCount).toBe(2);
    expect(session.rejectedCount).toBe(0);
    expect(session.evidenceState.stationarySoundChanges).toBe(0);
  });
});

function temporaryAxisSession(): ScanSession {
  return new ScanSession({
    startedAt: 0,
    durationMs: 5000,
    sensitivity: "Normal",
    profile: "All",
    method: "temporary-axis"
  });
}

function add(
  session: ScanSession,
  timestamp: number,
  imuPosition: number,
  calibratedProgress: number | null,
  signalAboveNoiseDb: number,
  relativeLevelPercent: number
): void {
  session.addAnalysis(makeAudioAnalysis(timestamp, -38), {
    relativeLevelPercent,
    signalAboveNoiseDb,
    calibratedProgress,
    motion: null,
    imuAxis: calibratedProgress === null ? null : "x",
    imuPosition
  });
}
