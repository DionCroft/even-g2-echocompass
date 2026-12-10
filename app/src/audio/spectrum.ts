import { clamp } from "../utils/clamp";
import { classifyFrequencyBand, type FrequencyBand } from "./frequency-bands";
import { filterProfiles, soundProfiles, type SoundProfile } from "./filter-profiles";
import { realFft } from "./fft";
import { G2_SAMPLE_RATE } from "./pcm";

export interface ProfileEnergy {
  readonly energy: number;
  readonly rms: number;
  readonly dbfs: number;
  readonly dominantFrequency: number | null;
  readonly magnitude: number;
}

export interface SpectralAnalysis {
  readonly dominantFrequency: number | null;
  readonly band: FrequencyBand;
  readonly magnitude: number;
  readonly selectedProfile: SoundProfile;
  readonly selectedProfileEnergy: number;
  readonly selectedProfileRms: number;
  readonly selectedProfileDbfs: number;
  readonly profileEnergies: Record<SoundProfile, ProfileEnergy>;
  readonly windowSize: number;
}

export interface SpectralAnalysisOptions {
  readonly sampleRate?: number;
  readonly maxWindowSize?: number;
  readonly profile?: SoundProfile;
  readonly minFrequency?: number;
  readonly maxFrequency?: number;
}

const SILENCE_RMS = 0.0005;

export function analyzeSpectrum(
  samples: ArrayLike<number>,
  options: SpectralAnalysisOptions = {}
): SpectralAnalysis {
  const sampleRate = options.sampleRate ?? G2_SAMPLE_RATE;
  const selectedProfile = options.profile ?? "All";
  const timeRms = calculateRmsWithoutDc(samples);

  if (samples.length < 64 || timeRms < SILENCE_RMS) {
    return emptySpectrum(selectedProfile);
  }

  const fft = realFft(samples, sampleRate, options.maxWindowSize ?? 2048);
  if (fft.windowSize < 64) {
    return emptySpectrum(selectedProfile);
  }

  const profileEnergies = {} as Record<SoundProfile, ProfileEnergy>;
  for (const profile of soundProfiles) {
    const definition = filterProfiles[profile];
    const minFrequency = profile === selectedProfile && options.minFrequency
      ? options.minFrequency
      : definition.minFrequency;
    const maxFrequency = profile === selectedProfile && options.maxFrequency
      ? options.maxFrequency
      : definition.maxFrequency;
    profileEnergies[profile] = analyzeRange(fft.magnitudes, fft.binWidth, minFrequency, maxFrequency);
  }

  const selected = profileEnergies[selectedProfile];
  return {
    dominantFrequency: selected.dominantFrequency,
    band: classifyFrequencyBand(selected.dominantFrequency),
    magnitude: selected.magnitude,
    selectedProfile,
    selectedProfileEnergy: selected.energy,
    selectedProfileRms: selected.rms,
    selectedProfileDbfs: selected.dbfs,
    profileEnergies,
    windowSize: fft.windowSize
  };
}

export function emptySpectrum(profile: SoundProfile = "All"): SpectralAnalysis {
  const empty: ProfileEnergy = {
    energy: 0,
    rms: 0,
    dbfs: -120,
    dominantFrequency: null,
    magnitude: 0
  };
  const profileEnergies = Object.fromEntries(soundProfiles.map((name) => [name, { ...empty }])) as Record<
    SoundProfile,
    ProfileEnergy
  >;

  return {
    dominantFrequency: null,
    band: "Low",
    magnitude: 0,
    selectedProfile: profile,
    selectedProfileEnergy: 0,
    selectedProfileRms: 0,
    selectedProfileDbfs: -120,
    profileEnergies,
    windowSize: 0
  };
}

function analyzeRange(
  magnitudes: Float64Array,
  binWidth: number,
  minFrequency: number,
  maxFrequency: number
): ProfileEnergy {
  const startBin = Math.max(1, Math.ceil(minFrequency / binWidth));
  const endBin = Math.min(magnitudes.length - 1, Math.floor(maxFrequency / binWidth));
  let energy = 0;
  let bestBin = 0;
  let bestMagnitude = 0;

  for (let bin = startBin; bin <= endBin; bin += 1) {
    const magnitude = magnitudes[bin];
    energy += magnitude * magnitude;
    if (magnitude > bestMagnitude) {
      bestMagnitude = magnitude;
      bestBin = bin;
    }
  }

  const rms = Math.sqrt(energy / 2);
  const dbfs = rms > 0 ? 20 * Math.log10(rms) : -120;
  const dominantFrequency = bestBin > 0
    ? interpolateFrequency(magnitudes, bestBin, binWidth)
    : null;

  return {
    energy,
    rms,
    dbfs: clamp(dbfs, -120, 6),
    dominantFrequency,
    magnitude: bestMagnitude
  };
}

function interpolateFrequency(magnitudes: Float64Array, bin: number, binWidth: number): number {
  const left = magnitudes[bin - 1] ?? 0;
  const centre = magnitudes[bin] ?? 0;
  const right = magnitudes[bin + 1] ?? 0;
  const denominator = left - 2 * centre + right;
  const offset = Math.abs(denominator) > Number.EPSILON
    ? clamp(0.5 * (left - right) / denominator, -0.5, 0.5)
    : 0;
  return (bin + offset) * binWidth;
}

function calculateRmsWithoutDc(samples: ArrayLike<number>): number {
  if (samples.length === 0) {
    return 0;
  }

  let mean = 0;
  for (let index = 0; index < samples.length; index += 1) {
    mean += Number(samples[index]) || 0;
  }
  mean /= samples.length;

  let sumSquares = 0;
  for (let index = 0; index < samples.length; index += 1) {
    const value = (Number(samples[index]) || 0) - mean;
    sumSquares += value * value;
  }
  return Math.sqrt(sumSquares / samples.length);
}

