import { describe, expect, it } from "vitest";
import { cycleSoundProfile, filterProfiles, soundProfiles } from "../src/audio/filter-profiles";
import { analyzeSpectrum } from "../src/audio/spectrum";
import { sineWave } from "./helpers";

describe("sound filter profiles", () => {
  it("defines All, Hum, Mid and Beep in stable order", () => {
    expect(soundProfiles).toEqual(["All", "Hum", "Mid", "Beep"]);
  });

  it("uses the documented local frequency ranges", () => {
    expect(filterProfiles.All).toMatchObject({ minFrequency: 80, maxFrequency: 7000 });
    expect(filterProfiles.Hum).toMatchObject({ minFrequency: 40, maxFrequency: 500 });
    expect(filterProfiles.Mid).toMatchObject({ minFrequency: 300, maxFrequency: 2500 });
    expect(filterProfiles.Beep).toMatchObject({ minFrequency: 1000, maxFrequency: 7000 });
  });

  it("cycles forward and backward with wraparound", () => {
    expect(cycleSoundProfile("All", -1)).toBe("Beep");
    expect(cycleSoundProfile("Beep", 1)).toBe("All");
  });

  it("prioritises profile-specific energy while All remains broad", () => {
    const low = analyzeSpectrum(sineWave(200), { profile: "Hum" });
    const high = analyzeSpectrum(sineWave(3000), { profile: "Beep" });

    expect(low.selectedProfileEnergy).toBeGreaterThan(0);
    expect(high.selectedProfileEnergy).toBeGreaterThan(0);
    expect(low.profileEnergies.All.energy).toBeGreaterThan(0);
    expect(high.profileEnergies.All.energy).toBeGreaterThan(0);
  });
});
