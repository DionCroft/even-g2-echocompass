import { describe, expect, it } from "vitest";
import { ScanSession } from "../src/compass/scan-session";
import { makeAudioAnalysis } from "./helpers";

describe("scan visual snapshot", () => {
  it("uses robust nine-bin levels and ignores a single isolated spike", () => {
    const session = new ScanSession({
      startedAt: 0,
      durationMs: 9000,
      sensitivity: "Normal",
      profile: "All",
      method: "timed-sweep"
    });

    add(session, 500, 95);
    add(session, 4500, 70);
    add(session, 4600, 80);
    const snapshot = session.getVisualSnapshot();

    expect(snapshot.binLevels).toHaveLength(9);
    expect(snapshot.binLevels[0]).toBe(0);
    expect(snapshot.strongestBinIndex).toBe(4);
    expect(snapshot.currentBinIndex).toBe(4);
    expect(Object.isFrozen(snapshot)).toBe(true);
    expect(Object.isFrozen(snapshot.binLevels)).toBe(true);
  });

  it("does not let provisional visual reads change the final estimator", () => {
    const first = populatedSession();
    const second = populatedSession();

    first.getVisualSnapshot({ orientationProgress: 1, wrongWayDetected: true });

    expect(first.finish(9000)).toEqual(second.finish(9000));
  });
});

function populatedSession(): ScanSession {
  const session = new ScanSession({
    startedAt: 0,
    durationMs: 9000,
    sensitivity: "Normal",
    profile: "All",
    method: "timed-sweep"
  });
  for (const timestamp of [4200, 4400, 4600, 4800, 5000, 5200]) {
    add(session, timestamp, 78);
  }
  return session;
}

function add(session: ScanSession, timestamp: number, level: number): void {
  session.addAnalysis(makeAudioAnalysis(timestamp, -30), {
    relativeLevelPercent: level,
    signalAboveNoiseDb: 18,
    calibratedProgress: null,
    motion: null,
    imuAxis: null,
    imuPosition: null
  });
}
