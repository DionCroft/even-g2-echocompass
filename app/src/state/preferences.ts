import { soundProfiles, type SoundProfile } from "../audio/filter-profiles";
import { sensitivityModes, type SensitivityMode } from "../compass/compass-state";
import { isValidImuCalibration } from "../imu/calibrated-axis";
import type { ImuAxisCalibration } from "../imu/imu-types";

export const ECHO_COMPASS_PREFERENCES_KEY = "echocompass:preferences:v1";

export interface EchoCompassPreferences {
  readonly version: 1;
  readonly profile: SoundProfile;
  readonly sensitivity: SensitivityMode;
  readonly calibration: ImuAxisCalibration | null;
  readonly onboardingCompleted: boolean;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const defaultPreferences: EchoCompassPreferences = {
  version: 1,
  profile: "All",
  sensitivity: "Normal",
  calibration: null,
  onboardingCompleted: false
};

export function loadPreferences(storage: StorageLike | null = browserStorage()): EchoCompassPreferences {
  if (!storage) {
    return { ...defaultPreferences };
  }
  try {
    const raw = storage.getItem(ECHO_COMPASS_PREFERENCES_KEY);
    if (!raw) {
      return { ...defaultPreferences };
    }
    const value: unknown = JSON.parse(raw);
    if (!isRecord(value) || value.version !== 1) {
      return { ...defaultPreferences };
    }
    return {
      version: 1,
      profile: soundProfiles.includes(value.profile as SoundProfile) ? (value.profile as SoundProfile) : "All",
      sensitivity: sensitivityModes.includes(value.sensitivity as SensitivityMode)
        ? (value.sensitivity as SensitivityMode)
        : "Normal",
      calibration: isValidImuCalibration(value.calibration) ? value.calibration : null,
      onboardingCompleted: value.onboardingCompleted === true
    };
  } catch {
    return { ...defaultPreferences };
  }
}

export function savePreferences(
  preferences: EchoCompassPreferences,
  storage: StorageLike | null = browserStorage()
): boolean {
  if (!storage) {
    return false;
  }
  try {
    storage.setItem(ECHO_COMPASS_PREFERENCES_KEY, JSON.stringify(preferences));
    return true;
  } catch {
    return false;
  }
}

export function resetPreferences(storage: StorageLike | null = browserStorage()): void {
  try {
    storage?.removeItem(ECHO_COMPASS_PREFERENCES_KEY);
  } catch {
    // Storage can be disabled in a private WebView; defaults remain usable.
  }
}

function browserStorage(): StorageLike | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
