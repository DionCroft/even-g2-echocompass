import type { AudioAnalysis } from "../src/audio/audio-service";
import type { SoundProfile } from "../src/audio/filter-profiles";
import { soundProfiles } from "../src/audio/filter-profiles";
import type { ProfileEnergy } from "../src/audio/spectrum";

export const TEST_SAMPLE_RATE = 16000;

export function sineWave(
  frequencyHz: number,
  amplitude = 0.4,
  length = 4096,
  dcOffset = 0
): Float32Array {
  return Float32Array.from({ length }, (_, index) =>
    dcOffset + Math.sin((2 * Math.PI * frequencyHz * index) / TEST_SAMPLE_RATE) * amplitude
  );
}

export function makeProfileEnergy(dbfs: number, dominantFrequency = 1000): ProfileEnergy {
  const rms = dbfs <= -120 ? 0 : 10 ** (dbfs / 20);
  return {
    energy: rms * rms * 2,
    rms,
    dbfs,
    dominantFrequency: rms > 0 ? dominantFrequency : null,
    magnitude: rms
  };
}

export function makeProfileEnergies(
  dbfs = -60,
  overrides: Partial<Record<SoundProfile, number>> = {}
): Record<SoundProfile, ProfileEnergy> {
  return Object.fromEntries(
    soundProfiles.map((profile) => [profile, makeProfileEnergy(overrides[profile] ?? dbfs)])
  ) as Record<SoundProfile, ProfileEnergy>;
}

export function makeAudioAnalysis(
  timestamp: number,
  selectedProfileDbfs = -45,
  options: {
    profile?: SoundProfile;
    spectrumUpdated?: boolean;
    clipRatio?: number;
    dominantFrequency?: number | null;
    profileEnergies?: Record<SoundProfile, ProfileEnergy>;
  } = {}
): AudioAnalysis {
  const profile = options.profile ?? "All";
  const rms = 10 ** (selectedProfileDbfs / 20);
  const clipRatio = options.clipRatio ?? 0;
  const dominantFrequency = options.dominantFrequency === undefined ? 1000 : options.dominantFrequency;
  const profileEnergies = options.profileEnergies ?? makeProfileEnergies(selectedProfileDbfs);
  return {
    timestamp,
    sampleRate: TEST_SAMPLE_RATE,
    sampleCount: 2048,
    spectrumUpdated: options.spectrumUpdated ?? true,
    rms,
    dbfs: selectedProfileDbfs,
    levelPercent: 50,
    peak: Math.min(1, rms * Math.SQRT2),
    noiseState: "Moderate",
    dcOffset: 0,
    clipped: clipRatio > 0,
    clipRatio,
    dominantFrequency,
    band: "Mid",
    magnitude: rms,
    selectedProfile: profile,
    selectedProfileEnergy: profileEnergies[profile].energy,
    selectedProfileRms: profileEnergies[profile].rms,
    selectedProfileDbfs,
    profileEnergies,
    windowSize: 2048
  };
}
