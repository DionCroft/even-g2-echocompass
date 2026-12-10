import { describe, expect, it } from "vitest";
import {
  createInitialEchoCompassState,
  type EchoCompassPhase,
  type EchoCompassState,
  type ScanResult
} from "../src/compass/compass-state";
import {
  MAX_G2_LINES,
  MAX_G2_LINE_LENGTH,
  renderCompassDisplay,
  renderDisplayText,
  renderProgressMeter,
  renderSoundMeter
} from "../src/even/display";

const result: ScanResult = {
  direction: "Left",
  confidence: "High",
  quality: "Good",
  method: "timed-sweep",
  levelPercent: 78,
  peakAboveNoiseDb: 18,
  dominantFrequency: 1200,
  profile: "Beep",
  validSampleCount: 24,
  rejectedSampleCount: 2,
  completeness: 1,
  meter: "LEFT <<<"
};

describe("G2 display", () => {
  it("renders every phase with meaningful, non-blank G2 text", () => {
    for (const phase of phases) {
      const text = renderCompassDisplay(stateForPhase(phase));
      expect(text.trim().length).toBeGreaterThan(0);
    }
  });

  it("keeps every phase within compact line limits", () => {
    for (const phase of phases) {
      const lines = renderCompassDisplay(stateForPhase(phase)).split("\n");
      expect(lines.length).toBeLessThanOrEqual(MAX_G2_LINES);
      expect(lines.every((line) => line.length <= MAX_G2_LINE_LENGTH)).toBe(true);
    }
  });

  it("uses the wearer-relative acoustic radar for a valid result", () => {
    const text = renderCompassDisplay(stateForPhase("result"));

    expect(text).toContain("AHEAD");
    expect(text).toContain("FL   L   C   R   FR");
    expect(text).toContain("LEFT [");
    expect(text).toContain("RIGHT");
    expect(text).toContain("Strongest: Left");
    expect(text).toContain("Confidence: High");
    expect(text).not.toMatch(/north|south|east|west|bearing|degrees|heading/i);
  });

  it("shows an explicit no-clear-direction result and reason", () => {
    const state = stateForPhase("no-clear-direction", {
      lastScanResult: {
        ...result,
        direction: "No clear direction",
        confidence: "Low",
        quality: "Poor",
        meter: "NO CLEAR DIRECTION",
        reason: "Source too diffuse"
      }
    });
    const text = renderCompassDisplay(state);

    expect(text).toContain("NO CLEAR DIRECTION");
    expect(text).toContain("Source too diffuse");
  });

  it("shows clear microphone-permission recovery text", () => {
    const text = renderCompassDisplay(stateForPhase("microphone-unavailable"));

    expect(text).toContain("Microphone unavailable");
    expect(text).toContain("Check permission");
  });

  it("keeps system-exit help in all live interactive and recovery phases", () => {
    const interactive: EchoCompassPhase[] = [
      "booting",
      "starting-microphone",
      "calibrating-noise",
      "ready",
      "orienting-left",
      "left-reached",
      "holding-left",
      "scanning",
      "microphone-unavailable",
      "suspended",
      "resuming",
      "error"
    ];

    for (const phase of interactive) {
      expect(renderCompassDisplay(stateForPhase(phase))).toContain("Double: exit");
    }
  });

  it("preserves deliberate spaces in the compact radar alignment", () => {
    const text = renderCompassDisplay(stateForPhase("result"));

    expect(text).toContain("      AHEAD");
    expect(text).toContain("  FL   L   C   R   FR");
  });

  it("renders a fixed-width sound meter that reacts to live audio", () => {
    const idle = createInitialEchoCompassState();
    const quiet = withLiveAudio(idle, 2, 1);
    const heard = withLiveAudio(idle, 24, 8);
    const strong = withLiveAudio(idle, 58, 14);
    const loud = withLiveAudio(idle, 84, 22);
    const clipped = withLiveAudio(idle, 100, 30, true);

    expect(renderSoundMeter(idle)).toBe("SND [----------] 0% IDLE");
    expect(renderSoundMeter(quiet)).toContain("[----------] 2% QUIET");
    expect(renderSoundMeter(heard)).toContain("[##--------] 24% HEARD");
    expect(renderSoundMeter(strong)).toContain("[######----] 58% STRONG");
    expect(renderSoundMeter(loud)).toContain("[########--] 84% LOUD");
    expect(renderSoundMeter(clipped)).toContain("[##########] 100% CLIP");
  });

  it("clips meters without changing their visual width", () => {
    const base = createInitialEchoCompassState();
    const below = withLiveAudio(base, -500, -10);
    const above = withLiveAudio(base, 500, 100);

    expect(renderSoundMeter(below)).toContain("[----------] 0%");
    expect(renderSoundMeter(above)).toContain("[##########] 100%");
    expect(renderProgressMeter("SWEEP", -20)).toBe("SWEEP [----------] 0%");
    expect(renderProgressMeter("SWEEP", 20)).toBe("SWEEP [##########] 100%");
  });

  it("keeps the reactive meter and exit help when a ready notice is active", () => {
    const state = withLiveAudio(stateForPhase("ready", { temporaryNotice: "Profile changed" }), 42, 12);
    const text = renderCompassDisplay(state);

    expect(text).toContain("Profile changed");
    expect(text).toContain("SND [####------] 42% STRONG");
    expect(text).toContain("Double: exit");
    expect(text.split("\n")).toHaveLength(MAX_G2_LINES);
  });

  it("trims, truncates and drops empty custom lines safely", () => {
    const text = renderDisplayText(["  kept  ", "", "x".repeat(80)]);
    const lines = text.split("\n");

    expect(lines[0]).toBe("  kept");
    expect(lines[1]).toHaveLength(MAX_G2_LINE_LENGTH);
  });

  it("uses the live pulse map during ready and scanning states without claiming a source direction", () => {
    const ready = withLiveAudio(stateForPhase("ready"), 58, 14);
    const scanning = withLiveAudio(stateForPhase("scanning"), 58, 14);

    expect(renderCompassDisplay(ready)).toContain("STRONG: live sound | Tap scan");
    expect(renderCompassDisplay(ready)).not.toContain("Strongest:");
    expect(renderCompassDisplay(scanning)).toContain("TIMED > | Double: exit");
    expect(renderCompassDisplay(scanning)).toContain("LEFT [");
  });

  it("shows compact raw movement and sound-change values during an IMU-linked scan", () => {
    const base = withLiveAudio(stateForPhase("scanning"), 58, 14.3);
    const state: EchoCompassState = {
      ...base,
      scan: {
        ...base.scan,
        method: "temporary-axis",
        evidence: {
          ...base.scan.evidence,
          axis: "x",
          lastImuPosition: 0.045,
          imuDelta: 0.012,
          sweepProgress: 0.42,
          progressDelta: 0.08,
          signalAboveFloorDb: 14.3,
          signalDeltaDb: 2.1,
          relativeLevelDelta: 8,
          soundTrend: "rising",
          observedSampleCount: 5,
          movementLinkedSamples: 4,
          lastSampleAccepted: true
        }
      }
    };
    const text = renderCompassDisplay(state);

    expect(text).toContain("IMU X +0.045 d+0.012 > | Double: exit");
    expect(text).toContain("SND +14.3dB d+2.1dB UP");
    expect(text.split("\n")).toHaveLength(MAX_G2_LINES);
  });
});

const phases: EchoCompassPhase[] = [
  "booting",
  "starting-microphone",
  "calibrating-noise",
  "ready",
  "orienting-left",
  "left-reached",
  "holding-left",
  "scanning",
  "result",
  "no-clear-direction",
  "microphone-unavailable",
  "suspended",
  "resuming",
  "exit-requested",
  "error"
];

function stateForPhase(
  phase: EchoCompassPhase,
  changes: Partial<EchoCompassState> = {}
): EchoCompassState {
  const base = createInitialEchoCompassState();
  const lastScanResult = phase === "result" || phase === "no-clear-direction" ? result : null;
  return {
    ...base,
    phase,
    lastScanResult,
    statusMessage: phase === "error" ? "Display update failed safely" : base.statusMessage,
    ...changes
  };
}

function withLiveAudio(
  state: EchoCompassState,
  relativeLevelPercent: number,
  signalAboveFloorDb: number,
  clipped = false
): EchoCompassState {
  return {
    ...state,
    listening: true,
    live: {
      ...state.live,
      relativeLevelPercent,
      signalAboveFloorDb,
      clipped
    }
  };
}
