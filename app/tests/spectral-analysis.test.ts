import { describe, expect, it } from "vitest";
import { analyzeSpectrum } from "../src/audio/spectral-analysis";
import { realFft } from "../src/audio/fft";
import { sineWave } from "./helpers";

describe("spectral analysis", () => {
  it("classifies a 200 Hz sine as low or low-mid", () => {
    const analysis = analyzeSpectrum(sineWave(200, 0.4));

    expect(analysis.dominantFrequency).toBeGreaterThan(150);
    expect(analysis.dominantFrequency).toBeLessThan(260);
    expect(["Low", "Low-mid"]).toContain(analysis.band);
  });

  it("classifies a 1000 Hz sine as mid", () => {
    const analysis = analyzeSpectrum(sineWave(1000, 0.4));

    expect(analysis.dominantFrequency).toBeGreaterThan(930);
    expect(analysis.dominantFrequency).toBeLessThan(1070);
    expect(analysis.band).toBe("Mid");
  });

  it("classifies a 3000 Hz sine as high-mid or high", () => {
    const analysis = analyzeSpectrum(sineWave(3000, 0.4));

    expect(analysis.dominantFrequency).toBeGreaterThan(2900);
    expect(analysis.dominantFrequency).toBeLessThan(3100);
    expect(["High-mid", "High"]).toContain(analysis.band);
  });

  it("keeps interpolated frequency accuracy within one FFT bin", () => {
    const analysis = analyzeSpectrum(sineWave(1234, 0.35));

    expect(analysis.dominantFrequency).toBeCloseTo(1234, -1);
  });

  it("removes DC before selecting a dominant frequency", () => {
    const analysis = analyzeSpectrum(sineWave(1000, 0.2, 4096, 0.45));

    expect(analysis.dominantFrequency).toBeCloseTo(1000, -1);
  });

  it("returns an empty safe spectrum for silence", () => {
    const analysis = analyzeSpectrum(new Float32Array(2048));

    expect(analysis.dominantFrequency).toBeNull();
    expect(analysis.windowSize).toBe(0);
  });

  it("selects a dominant frequency only inside the active profile", () => {
    const mixed = Float32Array.from(sineWave(200, 0.45), (value, index) => value + sineWave(3000, 0.2)[index]);
    const hum = analyzeSpectrum(mixed, { profile: "Hum" });
    const beep = analyzeSpectrum(mixed, { profile: "Beep" });

    expect(hum.dominantFrequency).toBeCloseTo(200, -1);
    expect(beep.dominantFrequency).toBeCloseTo(3000, -1);
  });

  it("places low, mid and high tones into their intended profile energies", () => {
    const low = analyzeSpectrum(sineWave(200), { profile: "All" });
    const mid = analyzeSpectrum(sineWave(1000), { profile: "All" });
    const high = analyzeSpectrum(sineWave(3000), { profile: "All" });

    expect(low.profileEnergies.Hum.energy).toBeGreaterThan(low.profileEnergies.Beep.energy * 100);
    expect(mid.profileEnergies.Mid.energy).toBeGreaterThan(mid.profileEnergies.Hum.energy * 100);
    expect(high.profileEnergies.Beep.energy).toBeGreaterThan(high.profileEnergies.Hum.energy * 100);
  });

  it("uses a radix-2 FFT window no larger than requested", () => {
    const fft = realFft(sineWave(1000, 0.4, 1500), 16000, 1500);

    expect(fft.windowSize).toBe(1024);
    expect(fft.magnitudes).toHaveLength(513);
  });
});
