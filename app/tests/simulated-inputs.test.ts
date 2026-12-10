import { afterEach, describe, expect, it, vi } from "vitest";
import { analyzeLoudness } from "../src/audio/loudness";
import { decodePcm16Le } from "../src/audio/pcm";
import { SimulatedMic, simulatedMicPresets } from "../src/audio/simulated-mic";
import { createSimulatedMotion } from "../src/imu/simulated-motion";

function levelFor(preset: Parameters<SimulatedMic["start"]>[0] extends infer _T ? string : never, elapsed: number): number {
  const mic = new SimulatedMic({ onPcmChunk: () => undefined });
  mic.update({ preset: preset as (typeof simulatedMicPresets)[number], levelPercent: 60 });
  return analyzeLoudness(decodePcm16Le(mic.createChunk(elapsed)).samples).rms;
}

describe("simulated hardware inputs", () => {
  afterEach(() => vi.restoreAllMocks());

  it("contains every required microphone preset", () => {
    expect(simulatedMicPresets).toHaveLength(13);
    expect(simulatedMicPresets).toContain("moving-right-to-left");
    expect(simulatedMicPresets).toContain("clipped");
  });

  it("keeps quiet-room output near the noise floor", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    expect(levelFor("quiet-room", 0)).toBeLessThan(0.01);
  });

  it("produces clipped samples for the clipped source", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const mic = new SimulatedMic({ onPcmChunk: () => undefined });
    mic.update({ preset: "clipped" });
    expect(analyzeLoudness(decodePcm16Le(mic.createChunk(0)).samples).clipped).toBe(true);
  });

  it("moves loudness from left to right over the scan", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    expect(levelFor("moving-left-to-right", 4.8)).toBeGreaterThan(levelFor("moving-left-to-right", 0.2));
  });

  it("creates deterministic motion sequence shapes", () => {
    const still = createSimulatedMotion("no-movement").filter((sample) => sample !== null);
    const invalid = createSimulatedMotion("invalid-data");
    expect(new Set(still.map((sample) => sample.x))).toEqual(new Set([0.2]));
    expect(invalid.filter((sample) => sample === null).length).toBeGreaterThan(0);
  });
});
