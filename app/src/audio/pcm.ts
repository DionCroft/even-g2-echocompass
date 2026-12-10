import { clamp } from "../utils/clamp";

export const G2_SAMPLE_RATE = 16000;

export interface PcmDecodeResult {
  readonly samples: Float32Array;
  readonly ignoredTrailingByte: boolean;
  readonly clippedSampleCount: number;
}

export function coercePcm16LeBuffer(input: unknown): Uint8Array | null {
  if (input instanceof Uint8Array) {
    return input;
  }

  if (input instanceof ArrayBuffer) {
    return new Uint8Array(input);
  }

  if (ArrayBuffer.isView(input)) {
    return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  }

  if (Array.isArray(input)) {
    return Uint8Array.from(input.map((value) => clampByte(Number(value))));
  }

  if (typeof input === "string") {
    return decodeBase64Bytes(input);
  }

  return null;
}

export function pcm16LeToFloat32(pcm: Uint8Array): Float32Array {
  return decodePcm16Le(pcm).samples;
}

export function decodePcm16Le(pcm: Uint8Array): PcmDecodeResult {
  const sampleCount = Math.floor(pcm.byteLength / 2);
  const samples = new Float32Array(sampleCount);
  let clippedSampleCount = 0;

  for (let i = 0; i < sampleCount; i += 1) {
    const byteIndex = i * 2;
    const unsigned = pcm[byteIndex] | (pcm[byteIndex + 1] << 8);
    const signed = unsigned & 0x8000 ? unsigned - 0x10000 : unsigned;
    samples[i] = clamp(signed / 32768, -1, 1);
    if (signed <= -32768 || signed >= 32767) {
      clippedSampleCount += 1;
    }
  }

  return {
    samples,
    ignoredTrailingByte: pcm.byteLength % 2 !== 0,
    clippedSampleCount
  };
}

export function float32ToPcm16Le(samples: ArrayLike<number>): Uint8Array {
  const pcm = new Uint8Array(samples.length * 2);

  for (let i = 0; i < samples.length; i += 1) {
    const value = clamp(samples[i], -1, 1);
    const signed = value < 0 ? Math.round(value * 32768) : Math.round(value * 32767);
    const sample = signed < 0 ? signed + 0x10000 : signed;
    const byteIndex = i * 2;
    pcm[byteIndex] = sample & 0xff;
    pcm[byteIndex + 1] = (sample >> 8) & 0xff;
  }

  return pcm;
}

export function resampleLinear(
  samples: Float32Array,
  sourceSampleRate: number,
  targetSampleRate = G2_SAMPLE_RATE
): Float32Array {
  if (
    samples.length === 0 ||
    !Number.isFinite(sourceSampleRate) ||
    !Number.isFinite(targetSampleRate) ||
    sourceSampleRate <= 0 ||
    targetSampleRate <= 0
  ) {
    return new Float32Array(0);
  }

  if (sourceSampleRate === targetSampleRate) {
    return samples.slice();
  }

  const outputLength = Math.max(1, Math.round((samples.length * targetSampleRate) / sourceSampleRate));
  const output = new Float32Array(outputLength);
  const sourceStep = sourceSampleRate / targetSampleRate;

  for (let index = 0; index < outputLength; index += 1) {
    const sourcePosition = Math.min(samples.length - 1, index * sourceStep);
    const leftIndex = Math.floor(sourcePosition);
    const rightIndex = Math.min(samples.length - 1, leftIndex + 1);
    const mix = sourcePosition - leftIndex;
    output[index] = samples[leftIndex] * (1 - mix) + samples[rightIndex] * mix;
  }

  return output;
}

function clampByte(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }

  return clamp(Math.round(value), 0, 255);
}

function decodeBase64Bytes(value: string): Uint8Array | null {
  const decoder = globalThis.atob;

  if (typeof decoder !== "function") {
    return null;
  }

  try {
    const binary = decoder(value);
    const bytes = new Uint8Array(binary.length);

    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i) & 0xff;
    }

    return bytes;
  } catch {
    return null;
  }
}
