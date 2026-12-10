import { clamp } from "../utils/clamp";
import { float32ToPcm16Le, G2_SAMPLE_RATE } from "./pcm";

export const simulatedMicPresets = [
  "quiet-room",
  "constant-200-hz",
  "constant-1-khz",
  "high-3-khz-beep",
  "intermittent-beep",
  "loudest-left",
  "loudest-centre",
  "loudest-right",
  "broad-uniform",
  "weak-ambiguous",
  "clipped",
  "moving-left-to-right",
  "moving-right-to-left"
] as const;

export type SimulatedMicPreset = (typeof simulatedMicPresets)[number];

export interface SimulatedMicOptions {
  readonly onPcmChunk: (chunk: Uint8Array) => void;
  readonly now?: () => number;
}

export interface SimulatedMicSettings {
  readonly preset: SimulatedMicPreset;
  readonly levelPercent: number;
  readonly frequencyHz: number;
}

const CHUNK_SIZE = 512;
const SWEEP_SECONDS = 5;

export class SimulatedMic {
  private timer: ReturnType<typeof setInterval> | null = null;
  private phase = 0;
  private overtonePhase = 0;
  private startedAt = 0;
  private settings: SimulatedMicSettings = {
    preset: "constant-1-khz",
    levelPercent: 55,
    frequencyHz: 1000
  };

  constructor(private readonly options: SimulatedMicOptions) {}

  start(settings?: Partial<SimulatedMicSettings>): void {
    this.settings = { ...this.settings, ...settings };
    this.startedAt = this.options.now?.() ?? Date.now();
    if (this.timer) {
      return;
    }
    this.timer = setInterval(() => {
      this.emitChunk();
    }, (CHUNK_SIZE / G2_SAMPLE_RATE) * 1000);
  }

  update(settings: Partial<SimulatedMicSettings>): void {
    this.settings = { ...this.settings, ...settings };
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  createChunk(elapsedSeconds: number): Uint8Array {
    const samples = new Float32Array(CHUNK_SIZE);
    const frequency = this.frequencyForPreset();
    const amplitude = this.amplitudeForPreset(elapsedSeconds);

    for (let index = 0; index < CHUNK_SIZE; index += 1) {
      const tone = Math.sin(this.phase);
      const broad = this.settings.preset === "broad-uniform"
        ? 0.45 * Math.sin(this.overtonePhase) + 0.28 * Math.sin(this.overtonePhase * 1.91)
        : 0;
      const noise = (Math.random() * 2 - 1) * this.noiseForPreset();
      samples[index] = clamp(tone * amplitude + broad * amplitude + noise, -1, 1);
      this.phase = wrapPhase(this.phase + (2 * Math.PI * frequency) / G2_SAMPLE_RATE);
      this.overtonePhase = wrapPhase(this.overtonePhase + (2 * Math.PI * 613) / G2_SAMPLE_RATE);
    }

    return float32ToPcm16Le(samples);
  }

  private emitChunk(): void {
    const elapsedSeconds = ((this.options.now?.() ?? Date.now()) - this.startedAt) / 1000;
    this.options.onPcmChunk(this.createChunk(elapsedSeconds));
  }

  private amplitudeForPreset(elapsedSeconds: number): number {
    const base = clamp(this.settings.levelPercent, 0, 100) / 150;
    const progress = ((elapsedSeconds % SWEEP_SECONDS) + SWEEP_SECONDS) % SWEEP_SECONDS / SWEEP_SECONDS;
    switch (this.settings.preset) {
      case "quiet-room":
        return 0;
      case "intermittent-beep":
        return Math.floor(elapsedSeconds * 2) % 2 === 0 ? base : base * 0.03;
      case "loudest-left":
        return 0.025 + base * gaussian(progress, 0.08, 0.13);
      case "loudest-centre":
        return 0.025 + base * gaussian(progress, 0.5, 0.14);
      case "loudest-right":
        return 0.025 + base * gaussian(progress, 0.92, 0.13);
      case "weak-ambiguous":
        return 0.015 + base * 0.035 * (1 + Math.sin(progress * Math.PI * 4));
      case "clipped":
        return 1.8;
      case "moving-left-to-right":
        return 0.02 + base * progress;
      case "moving-right-to-left":
        return 0.02 + base * (1 - progress);
      case "broad-uniform":
        return base * 0.45;
      default:
        return base;
    }
  }

  private frequencyForPreset(): number {
    switch (this.settings.preset) {
      case "constant-200-hz":
      case "loudest-left":
      case "loudest-centre":
      case "loudest-right":
      case "moving-left-to-right":
      case "moving-right-to-left":
        return 200;
      case "high-3-khz-beep":
      case "intermittent-beep":
        return 3000;
      case "quiet-room":
        return 120;
      default:
        return this.settings.frequencyHz || 1000;
    }
  }

  private noiseForPreset(): number {
    switch (this.settings.preset) {
      case "quiet-room":
        return 0.003;
      case "weak-ambiguous":
        return 0.014;
      case "broad-uniform":
        return 0.01;
      default:
        return 0.004;
    }
  }
}

function gaussian(value: number, centre: number, width: number): number {
  const distance = (value - centre) / width;
  return Math.exp(-0.5 * distance * distance);
}

function wrapPhase(value: number): number {
  return value >= Math.PI * 2 ? value - Math.PI * 2 : value;
}
