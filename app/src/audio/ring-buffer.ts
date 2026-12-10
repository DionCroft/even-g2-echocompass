export class FloatRingBuffer {
  private readonly buffer: Float32Array;
  private writeIndex = 0;
  private count = 0;

  constructor(private readonly capacity: number) {
    if (capacity <= 0 || !Number.isFinite(capacity)) {
      throw new Error("Ring buffer capacity must be positive.");
    }

    this.buffer = new Float32Array(capacity);
  }

  get length(): number {
    return this.count;
  }

  clear(): void {
    this.writeIndex = 0;
    this.count = 0;
    this.buffer.fill(0);
  }

  push(samples: ArrayLike<number>): void {
    for (let i = 0; i < samples.length; i += 1) {
      this.buffer[this.writeIndex] = samples[i];
      this.writeIndex = (this.writeIndex + 1) % this.capacity;
      this.count = Math.min(this.count + 1, this.capacity);
    }
  }

  values(maxSamples = this.count): Float32Array {
    const length = Math.min(Math.max(0, Math.floor(maxSamples)), this.count);
    const output = new Float32Array(length);
    const start = (this.writeIndex - length + this.capacity) % this.capacity;

    for (let i = 0; i < length; i += 1) {
      output[i] = this.buffer[(start + i) % this.capacity];
    }

    return output;
  }
}
