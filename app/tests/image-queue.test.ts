import { afterEach, describe, expect, it, vi } from "vitest";
import { SerializedImageQueue } from "../src/even/even-client";

interface Frame {
  readonly id: string;
}

describe("serialized image queue", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("serializes sends and replaces obsolete pending frames with the latest", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
    const first = deferred<boolean>();
    const send = vi.fn((frame: Frame) => frame.id === "first"
      ? first.promise
      : Promise.resolve(true));
    const queue = makeQueue(send);

    queue.enqueue({ id: "first" });
    queue.enqueue({ id: "obsolete" });
    queue.enqueue({ id: "latest" });
    expect(send.mock.calls.map(([frame]) => frame.id)).toEqual(["first"]);

    first.resolve(true);
    await vi.advanceTimersByTimeAsync(500);

    expect(send.mock.calls.map(([frame]) => frame.id)).toEqual(["first", "latest"]);
  });

  it("deduplicates signatures and enforces the 500 ms interval", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
    const send = vi.fn(async () => true);
    const queue = makeQueue(send);

    queue.enqueue({ id: "same" });
    await vi.advanceTimersByTimeAsync(0);
    queue.enqueue({ id: "same" });
    queue.enqueue({ id: "next" });
    await vi.advanceTimersByTimeAsync(499);
    expect(send).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it("disables visuals after repeated failures without throwing", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
    const onDisabled = vi.fn();
    const send = vi.fn(async () => false);
    const queue = new SerializedImageQueue<Frame>({
      signature: (frame) => frame.id,
      send,
      minIntervalMs: 500,
      maxFailures: 3,
      now: () => Date.now(),
      onDisabled
    });

    queue.enqueue({ id: "one" });
    await vi.advanceTimersByTimeAsync(0);
    queue.enqueue({ id: "two" });
    await vi.advanceTimersByTimeAsync(500);
    queue.enqueue({ id: "three" });
    await vi.advanceTimersByTimeAsync(500);

    expect(queue.isDisabled).toBe(true);
    expect(onDisabled).toHaveBeenCalledOnce();
    queue.enqueue({ id: "four" });
    await vi.advanceTimersByTimeAsync(1000);
    expect(send).toHaveBeenCalledTimes(3);
  });

  it("clears a pending frame during shutdown", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
    const first = deferred<boolean>();
    const send = vi.fn((frame: Frame) => frame.id === "first"
      ? first.promise
      : Promise.resolve(true));
    const queue = makeQueue(send);

    queue.enqueue({ id: "first" });
    queue.enqueue({ id: "pending" });
    queue.clear();
    first.resolve(true);
    await vi.advanceTimersByTimeAsync(1000);

    expect(send.mock.calls.map(([frame]) => frame.id)).toEqual(["first"]);
  });
});

function makeQueue(send: (frame: Frame) => Promise<boolean>): SerializedImageQueue<Frame> {
  return new SerializedImageQueue({
    signature: (frame) => frame.id,
    send,
    minIntervalMs: 500,
    now: () => Date.now()
  });
}

function deferred<T>(): { readonly promise: Promise<T>; readonly resolve: (value: T) => void } {
  let resolvePromise: (value: T) => void = () => undefined;
  const promise = new Promise<T>((resolve) => {
    resolvePromise = resolve;
  });
  return { promise, resolve: resolvePromise };
}
