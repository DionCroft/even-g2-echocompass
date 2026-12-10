import type { EvenClient } from "../even/even-client";
import { AnalysisThrottle } from "./analysis-throttle";
import { type SoundProfile } from "./filter-profiles";
import { FloatRingBuffer } from "./ring-buffer";
import { analyzeLoudness, type LoudnessAnalysis } from "./loudness";
import { decodePcm16Le, G2_SAMPLE_RATE } from "./pcm";
import { analyzeSpectrum, emptySpectrum, type SpectralAnalysis } from "./spectrum";

export type AudioSource = "none" | "g2-microphone" | "browser-microphone" | "simulator" | "unavailable";

export interface AudioAnalysis extends LoudnessAnalysis, SpectralAnalysis {
  readonly timestamp: number;
  readonly sampleRate: number;
  readonly sampleCount: number;
  readonly spectrumUpdated: boolean;
}

export interface AudioStartResult {
  readonly source: AudioSource;
  readonly message: string;
}

export interface AudioServiceOptions {
  readonly evenClient: EvenClient;
  readonly onAnalysis: (analysis: AudioAnalysis) => void;
  readonly onStatus?: (message: string) => void;
}

const ANALYSIS_WINDOW_SIZE = 2048;
const RING_BUFFER_SIZE = 8192;
const SPECTRUM_INTERVAL_MS = 250;

export class AudioService {
  private readonly ringBuffer = new FloatRingBuffer(RING_BUFFER_SIZE);
  private readonly spectrumThrottle = new AnalysisThrottle(SPECTRUM_INTERVAL_MS);
  private source: AudioSource = "none";
  private profile: SoundProfile = "All";
  private latestSpectrum: SpectralAnalysis = emptySpectrum();

  constructor(private readonly options: AudioServiceOptions) {}

  get currentSource(): AudioSource {
    return this.source;
  }

  setProfile(profile: SoundProfile): void {
    this.profile = profile;
    this.latestSpectrum = {
      ...this.latestSpectrum,
      selectedProfile: profile,
      selectedProfileEnergy: this.latestSpectrum.profileEnergies[profile].energy,
      selectedProfileRms: this.latestSpectrum.profileEnergies[profile].rms,
      selectedProfileDbfs: this.latestSpectrum.profileEnergies[profile].dbfs,
      dominantFrequency: this.latestSpectrum.profileEnergies[profile].dominantFrequency,
      magnitude: this.latestSpectrum.profileEnergies[profile].magnitude
    };
  }

  async startG2Microphone(): Promise<AudioStartResult> {
    const result = await this.options.evenClient.startMicrophone((chunk) => {
      this.processPcmChunk(chunk);
    });

    this.source = result.started ? "g2-microphone" : "unavailable";
    this.options.onStatus?.(result.message);

    return {
      source: this.source,
      message: result.message
    };
  }

  startLocalInput(source: Extract<AudioSource, "browser-microphone" | "simulator">): AudioStartResult {
    this.source = source;
    this.options.onStatus?.(`${sourceLabel(source)} running.`);

    return {
      source,
      message: `${sourceLabel(source)} running.`
    };
  }

  async stop(): Promise<void> {
    await this.options.evenClient.stopMicrophone();
    this.source = "none";
  }

  resetAnalysis(): void {
    this.ringBuffer.clear();
    this.spectrumThrottle.reset();
    this.latestSpectrum = emptySpectrum(this.profile);
  }

  processPcmChunk(chunk: Uint8Array): void {
    const decoded = decodePcm16Le(chunk);
    if (decoded.samples.length === 0) {
      return;
    }
    this.processFloatSamples(decoded.samples);
  }

  processFloatSamples(samples: Float32Array, timestamp = Date.now()): void {
    if (samples.length === 0) {
      return;
    }

    this.ringBuffer.push(samples);
    const window = this.ringBuffer.values(ANALYSIS_WINDOW_SIZE);
    const loudness = analyzeLoudness(window);
    const spectrumUpdated = window.length >= 64 && this.spectrumThrottle.shouldRun(timestamp);
    if (spectrumUpdated) {
      this.latestSpectrum = analyzeSpectrum(window, {
        sampleRate: G2_SAMPLE_RATE,
        maxWindowSize: ANALYSIS_WINDOW_SIZE,
        profile: this.profile
      });
    }

    this.options.onAnalysis({
      ...loudness,
      ...this.latestSpectrum,
      timestamp,
      sampleRate: G2_SAMPLE_RATE,
      sampleCount: window.length,
      spectrumUpdated
    });
  }
}

function sourceLabel(source: AudioSource): string {
  switch (source) {
    case "g2-microphone":
      return "G2 microphone";
    case "browser-microphone":
      return "Browser mic dev mode";
    case "simulator":
      return "Simulated mic";
    case "unavailable":
      return "Audio unavailable";
    default:
      return "Audio";
  }
}
