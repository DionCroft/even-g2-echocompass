import { describe, expect, it } from "vitest";
import { analyzeLoudness, minimumScanLevelForSensitivity } from "../src/audio/loudness";
import { sineWave } from "./helpers";

describe("loudness analysis", () => {
  it("reports silence as a low level", () => {
    const analysis = analyzeLoudness(new Float32Array(1024));

    expect(analysis.rms).toBe(0);
    expect(analysis.levelPercent).toBe(0);
    expect(analysis.noiseState).toBe("Quiet");
  });

  it("detects measurable RMS for a sine wave", () => {
    const analysis = analyzeLoudness(sineWave(1000, 0.2));

    expect(analysis.rms).toBeGreaterThan(0.12);
    expect(analysis.dbfs).toBeLessThan(0);
    expect(analysis.levelPercent).toBeGreaterThan(20);
  });

  it("gives higher level to louder sine waves", () => {
    const quiet = analyzeLoudness(sineWave(1000, 0.05));
    const loud = analyzeLoudness(sineWave(1000, 0.4));

    expect(loud.rms).toBeGreaterThan(quiet.rms);
    expect(loud.levelPercent).toBeGreaterThan(quiet.levelPercent);
  });

  it("removes a steady DC offset before measuring RMS", () => {
    const analysis = analyzeLoudness(sineWave(1000, 0.2, 4096, 0.3));

    expect(analysis.dcOffset).toBeCloseTo(0.3, 2);
    expect(analysis.rms).toBeCloseTo(0.2 / Math.SQRT2, 2);
  });

  it("reports clipping and its sample ratio", () => {
    const analysis = analyzeLoudness(new Float32Array([1, -1, 0, 0]));

    expect(analysis.clipped).toBe(true);
    expect(analysis.clipRatio).toBe(0.5);
  });

  it("uses stricter scan minimums at lower sensitivity", () => {
    expect(minimumScanLevelForSensitivity("Low")).toBeGreaterThan(minimumScanLevelForSensitivity("Normal"));
    expect(minimumScanLevelForSensitivity("Normal")).toBeGreaterThan(minimumScanLevelForSensitivity("High"));
  });
});
