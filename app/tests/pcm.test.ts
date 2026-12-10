import { describe, expect, it } from "vitest";
import {
  coercePcm16LeBuffer,
  decodePcm16Le,
  float32ToPcm16Le,
  pcm16LeToFloat32,
  resampleLinear
} from "../src/audio/pcm";

describe("PCM conversion", () => {
  it("converts signed 16-bit little-endian PCM to normalised floats", () => {
    const pcm = new Uint8Array([0x00, 0x00, 0xff, 0x7f, 0x00, 0x80]);
    const samples = pcm16LeToFloat32(pcm);

    expect(samples[0]).toBeCloseTo(0, 5);
    expect(samples[1]).toBeCloseTo(32767 / 32768, 5);
    expect(samples[2]).toBeCloseTo(-1, 5);
  });

  it("keeps silence near zero", () => {
    const samples = pcm16LeToFloat32(new Uint8Array(64));

    expect([...samples].every((sample) => Math.abs(sample) < 0.00001)).toBe(true);
  });

  it("clamps max and min values when encoding", () => {
    const encoded = float32ToPcm16Le(new Float32Array([-2, 0, 2]));
    const decoded = pcm16LeToFloat32(encoded);

    expect(decoded[0]).toBeCloseTo(-1, 5);
    expect(decoded[1]).toBeCloseTo(0, 5);
    expect(decoded[2]).toBeGreaterThan(0.99);
  });

  it("reports an ignored trailing byte without throwing", () => {
    const decoded = decodePcm16Le(new Uint8Array([0x00, 0x00, 0xff]));

    expect(decoded.samples).toHaveLength(1);
    expect(decoded.ignoredTrailingByte).toBe(true);
  });

  it("counts signed extrema as clipped samples", () => {
    const decoded = decodePcm16Le(new Uint8Array([0x00, 0x80, 0xff, 0x7f, 0x00, 0x00]));

    expect(decoded.clippedSampleCount).toBe(2);
  });

  it("coerces supported SDK payload shapes and rejects malformed values", () => {
    expect(coercePcm16LeBuffer([0, 128])).toEqual(new Uint8Array([0, 128]));
    expect(coercePcm16LeBuffer(new Uint16Array([42]))).toBeInstanceOf(Uint8Array);
    expect(coercePcm16LeBuffer({ audio: true })).toBeNull();
  });

  it("resamples browser audio to the expected length and preserves silence", () => {
    const output = resampleLinear(new Float32Array(480).fill(0), 48000, 16000);

    expect(output).toHaveLength(160);
    expect([...output].every((value) => value === 0)).toBe(true);
  });
});
