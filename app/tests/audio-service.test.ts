import { describe, expect, it, vi } from "vitest";
import { AudioService, type AudioAnalysis } from "../src/audio/audio-service";
import type { EvenClient, PcmChunkHandler } from "../src/even/even-client";
import type { RawImuHandler } from "../src/even/even-client";

function fakeClient(started = true): EvenClient & { microphoneStarts: number; microphoneStops: number } {
  let starts = 0;
  let stops = 0;
  const client = {
    mode: "simulator" as const,
    projectName: "EchoCompass" as const,
    bridgeAvailable: false,
    get microphoneStarts() { return starts; },
    get microphoneStops() { return stops; },
    initialize: async () => ({ bridgeAvailable: false, message: "test" }),
    startMicrophone: async (_handler: PcmChunkHandler) => {
      starts += 1;
      return { started, message: started ? "started" : "unavailable" };
    },
    stopMicrophone: async () => { stops += 1; },
    startImu: async (_handler: RawImuHandler) => false,
    stopImu: async () => undefined,
    sendDisplayText: (_text: string) => undefined,
    sendDisplayVisual: () => undefined,
    onInput: (_handler: (event: unknown) => void) => () => undefined,
    shutdown: async () => undefined
  };
  return client;
}

describe("AudioService", () => {
  it("reports G2 microphone startup and stop", async () => {
    const client = fakeClient();
    const service = new AudioService({ evenClient: client, onAnalysis: vi.fn() });
    expect((await service.startG2Microphone()).source).toBe("g2-microphone");
    await service.stop();
    expect(client.microphoneStarts).toBe(1);
    expect(client.microphoneStops).toBe(1);
  });

  it("uses an unavailable source when microphone startup fails", async () => {
    const service = new AudioService({ evenClient: fakeClient(false), onAnalysis: vi.fn() });
    expect((await service.startG2Microphone()).source).toBe("unavailable");
  });

  it("ignores empty samples", () => {
    const onAnalysis = vi.fn();
    const service = new AudioService({ evenClient: fakeClient(), onAnalysis });
    service.processFloatSamples(new Float32Array());
    expect(onAnalysis).not.toHaveBeenCalled();
  });

  it("throttles FFT analysis to approximately four hertz", () => {
    const analyses: AudioAnalysis[] = [];
    const service = new AudioService({ evenClient: fakeClient(), onAnalysis: (analysis) => analyses.push(analysis) });
    const samples = new Float32Array(256).fill(0.2);
    service.processFloatSamples(samples, 0);
    service.processFloatSamples(samples, 100);
    service.processFloatSamples(samples, 250);
    expect(analyses.map((analysis) => analysis.spectrumUpdated)).toEqual([true, false, true]);
  });

  it("switches selected filter without clearing the audio service", () => {
    const analyses: AudioAnalysis[] = [];
    const service = new AudioService({ evenClient: fakeClient(), onAnalysis: (analysis) => analyses.push(analysis) });
    service.setProfile("Hum");
    service.processFloatSamples(new Float32Array(128).fill(0.1), 0);
    expect(analyses[analyses.length - 1]?.selectedProfile).toBe("Hum");
  });
});
