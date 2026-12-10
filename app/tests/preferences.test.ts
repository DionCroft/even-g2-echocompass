import { describe, expect, it } from "vitest";
import {
  ECHO_COMPASS_PREFERENCES_KEY,
  loadPreferences,
  resetPreferences,
  savePreferences,
  type StorageLike
} from "../src/state/preferences";

class MemoryStorage implements StorageLike {
  readonly values = new Map<string, string>();
  getItem(key: string): string | null { return this.values.get(key) ?? null; }
  setItem(key: string, value: string): void { this.values.set(key, value); }
  removeItem(key: string): void { this.values.delete(key); }
}

const validCalibration = {
  version: 1 as const,
  axis: "x" as const,
  polarity: 1 as const,
  leftReference: -1,
  rightReference: 1,
  stationaryNoise: 0.01,
  qualityScore: 0.9,
  createdAt: 42
};

describe("EchoCompass preferences", () => {
  it("restores profile, sensitivity, and valid calibration", () => {
    const storage = new MemoryStorage();
    expect(savePreferences({
      version: 1,
      profile: "Beep",
      sensitivity: "High",
      calibration: validCalibration,
      onboardingCompleted: true
    }, storage)).toBe(true);
    expect(loadPreferences(storage)).toMatchObject({ profile: "Beep", sensitivity: "High", calibration: validCalibration });
  });

  it("falls back safely for malformed JSON", () => {
    const storage = new MemoryStorage();
    storage.setItem(ECHO_COMPASS_PREFERENCES_KEY, "{not json");
    expect(loadPreferences(storage)).toMatchObject({ profile: "All", sensitivity: "Normal", calibration: null });
  });

  it("ignores malformed calibration data", () => {
    const storage = new MemoryStorage();
    storage.setItem(ECHO_COMPASS_PREFERENCES_KEY, JSON.stringify({
      version: 1,
      profile: "Hum",
      sensitivity: "Low",
      calibration: { ...validCalibration, rightReference: -1 }
    }));
    expect(loadPreferences(storage).calibration).toBeNull();
  });

  it("normalises unsupported enum values", () => {
    const storage = new MemoryStorage();
    storage.setItem(ECHO_COMPASS_PREFERENCES_KEY, JSON.stringify({ version: 1, profile: "Voice", sensitivity: "Extreme" }));
    expect(loadPreferences(storage)).toMatchObject({ profile: "All", sensitivity: "Normal" });
  });

  it("removes saved preferences on reset", () => {
    const storage = new MemoryStorage();
    storage.setItem(ECHO_COMPASS_PREFERENCES_KEY, "saved");
    resetPreferences(storage);
    expect(storage.getItem(ECHO_COMPASS_PREFERENCES_KEY)).toBeNull();
  });

  it("works with storage unavailable", () => {
    expect(savePreferences(loadPreferences(null), null)).toBe(false);
    expect(loadPreferences(null).profile).toBe("All");
  });
});
