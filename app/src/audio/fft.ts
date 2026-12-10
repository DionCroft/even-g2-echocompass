export interface RealFftResult {
  readonly magnitudes: Float64Array;
  readonly windowSize: number;
  readonly binWidth: number;
}

interface FftPlan {
  readonly bitReverse: Uint32Array;
  readonly cos: Float64Array;
  readonly sin: Float64Array;
  readonly window: Float64Array;
  readonly amplitudeScale: number;
}

const plans = new Map<number, FftPlan>();

/**
 * Iterative radix-2 Cooley-Tukey FFT for real microphone input. The Hann
 * window, bit-reversal table and twiddle factors are cached by window size.
 */
export function realFft(
  samples: ArrayLike<number>,
  sampleRate: number,
  requestedSize = 2048
): RealFftResult {
  const windowSize = choosePowerOfTwo(Math.min(samples.length, requestedSize));
  if (windowSize < 2) {
    return {
      magnitudes: new Float64Array(0),
      windowSize: 0,
      binWidth: 0
    };
  }

  const plan = getPlan(windowSize);
  const real = new Float64Array(windowSize);
  const imaginary = new Float64Array(windowSize);
  const offset = samples.length - windowSize;
  let mean = 0;

  for (let index = 0; index < windowSize; index += 1) {
    mean += Number(samples[offset + index]) || 0;
  }
  mean /= windowSize;

  for (let index = 0; index < windowSize; index += 1) {
    real[index] = ((Number(samples[offset + index]) || 0) - mean) * plan.window[index];
  }

  applyBitReversal(real, imaginary, plan.bitReverse);
  transformInPlace(real, imaginary, plan);

  const magnitudes = new Float64Array(windowSize / 2 + 1);
  for (let bin = 0; bin < magnitudes.length; bin += 1) {
    magnitudes[bin] = Math.hypot(real[bin], imaginary[bin]) * plan.amplitudeScale;
  }

  return {
    magnitudes,
    windowSize,
    binWidth: sampleRate / windowSize
  };
}

function choosePowerOfTwo(value: number): number {
  let size = 1;
  while (size * 2 <= value) {
    size *= 2;
  }
  return size;
}

function getPlan(size: number): FftPlan {
  const existing = plans.get(size);
  if (existing) {
    return existing;
  }

  const levels = Math.log2(size);
  const bitReverse = new Uint32Array(size);
  const cos = new Float64Array(size / 2);
  const sin = new Float64Array(size / 2);
  const window = new Float64Array(size);
  let windowSum = 0;

  for (let index = 0; index < size; index += 1) {
    bitReverse[index] = reverseBits(index, levels);
    window[index] = size === 1 ? 1 : 0.5 * (1 - Math.cos((2 * Math.PI * index) / (size - 1)));
    windowSum += window[index];
  }

  for (let index = 0; index < size / 2; index += 1) {
    const angle = (-2 * Math.PI * index) / size;
    cos[index] = Math.cos(angle);
    sin[index] = Math.sin(angle);
  }

  const plan: FftPlan = {
    bitReverse,
    cos,
    sin,
    window,
    amplitudeScale: windowSum > 0 ? 2 / windowSum : 0
  };
  plans.set(size, plan);
  return plan;
}

function reverseBits(value: number, bitCount: number): number {
  let reversed = 0;
  for (let bit = 0; bit < bitCount; bit += 1) {
    reversed = (reversed << 1) | ((value >> bit) & 1);
  }
  return reversed;
}

function applyBitReversal(real: Float64Array, imaginary: Float64Array, lookup: Uint32Array): void {
  for (let index = 0; index < lookup.length; index += 1) {
    const target = lookup[index];
    if (target <= index) {
      continue;
    }

    [real[index], real[target]] = [real[target], real[index]];
    [imaginary[index], imaginary[target]] = [imaginary[target], imaginary[index]];
  }
}

function transformInPlace(real: Float64Array, imaginary: Float64Array, plan: FftPlan): void {
  const size = real.length;

  for (let blockSize = 2; blockSize <= size; blockSize *= 2) {
    const half = blockSize / 2;
    const twiddleStep = size / blockSize;

    for (let start = 0; start < size; start += blockSize) {
      for (let offset = 0; offset < half; offset += 1) {
        const twiddle = offset * twiddleStep;
        const even = start + offset;
        const odd = even + half;
        const oddReal = real[odd] * plan.cos[twiddle] - imaginary[odd] * plan.sin[twiddle];
        const oddImaginary = real[odd] * plan.sin[twiddle] + imaginary[odd] * plan.cos[twiddle];
        const evenReal = real[even];
        const evenImaginary = imaginary[even];

        real[even] = evenReal + oddReal;
        imaginary[even] = evenImaginary + oddImaginary;
        real[odd] = evenReal - oddReal;
        imaginary[odd] = evenImaginary - oddImaginary;
      }
    }
  }
}

