import { float32ToPcm16Le, G2_SAMPLE_RATE, resampleLinear } from "./pcm";

export interface BrowserMicStartResult {
  readonly started: boolean;
  readonly message: string;
}

export interface BrowserMicDevOptions {
  readonly onPcmChunk: (chunk: Uint8Array) => void;
}

export class BrowserMicDev {
  private stream: MediaStream | null = null;
  private audioContext: AudioContext | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private processorNode: ScriptProcessorNode | null = null;
  private startPromise: Promise<BrowserMicStartResult> | null = null;
  private operationVersion = 0;

  constructor(private readonly options: BrowserMicDevOptions) {}

  start(): Promise<BrowserMicStartResult> {
    if (this.stream) {
      return Promise.resolve({ started: true, message: "Browser mic dev mode already running." });
    }
    if (this.startPromise) {
      return this.startPromise;
    }

    const operationVersion = ++this.operationVersion;
    const startPromise = this.startOnce(operationVersion);
    this.startPromise = startPromise;
    void startPromise.finally(() => {
      if (this.startPromise === startPromise) {
        this.startPromise = null;
      }
    });
    return startPromise;
  }

  private async startOnce(operationVersion: number): Promise<BrowserMicStartResult> {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      return {
        started: false,
        message: "Browser microphone unavailable."
      };
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (operationVersion !== this.operationVersion) {
        stream.getTracks().forEach((track) => track.stop());
        return { started: false, message: "Browser microphone startup cancelled." };
      }
      const browserWindow = typeof window === "undefined"
        ? null
        : (window as unknown as {
            AudioContext?: typeof AudioContext;
            webkitAudioContext?: typeof AudioContext;
          });
      const AudioContextCtor = browserWindow?.AudioContext ?? browserWindow?.webkitAudioContext;

      if (!AudioContextCtor) {
        stream.getTracks().forEach((track) => track.stop());
        return {
          started: false,
          message: "Browser microphone unavailable."
        };
      }

      const audioContext = new AudioContextCtor({ sampleRate: 16000 });
      const sourceNode = audioContext.createMediaStreamSource(stream);
      const processorNode = audioContext.createScriptProcessor(1024, 1, 1);

      processorNode.onaudioprocess = (event: AudioProcessingEvent) => {
        const channel = event.inputBuffer.getChannelData(0);
        const resampled = resampleLinear(channel, audioContext.sampleRate, G2_SAMPLE_RATE);
        this.options.onPcmChunk(float32ToPcm16Le(resampled));
      };

      sourceNode.connect(processorNode);
      processorNode.connect(audioContext.destination);

      if (operationVersion !== this.operationVersion) {
        processorNode.disconnect();
        sourceNode.disconnect();
        stream.getTracks().forEach((track) => track.stop());
        await audioContext.close();
        return { started: false, message: "Browser microphone startup cancelled." };
      }

      this.stream = stream;
      this.audioContext = audioContext;
      this.sourceNode = sourceNode;
      this.processorNode = processorNode;

      return {
        started: true,
        message: "Browser mic dev mode running."
      };
    } catch (error) {
      const message =
        error instanceof DOMException && error.name === "NotAllowedError"
          ? "Browser microphone permission denied."
          : "Browser microphone unavailable.";

      return {
        started: false,
        message
      };
    }
  }

  stop(): void {
    this.operationVersion += 1;
    this.processorNode?.disconnect();
    this.sourceNode?.disconnect();
    this.processorNode = null;
    this.sourceNode = null;

    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;

    void this.audioContext?.close();
    this.audioContext = null;
  }
}
