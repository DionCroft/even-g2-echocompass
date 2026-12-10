import type { EvenClient, RawImuHandler } from "../even/even-client";
import { calibratedAxisProgress } from "./calibrated-axis";
import { MotionAnalyzer } from "./motion-analyzer";
import {
  toFiniteImuSample,
  type ImuAxisCalibration,
  type ImuSample,
  type MotionAnalysis,
  type RawImuVector
} from "./imu-types";

export interface ImuReading extends ImuSample {
  readonly motion: MotionAnalysis;
  readonly calibratedProgress: number | null;
}

export interface ImuServiceOptions {
  readonly evenClient: EvenClient;
  readonly onReading: (reading: ImuReading) => void;
  readonly onStatus?: (message: string) => void;
  readonly now?: () => number;
}

export class ImuService {
  private readonly motionAnalyzer = new MotionAnalyzer();
  private latestReading: ImuReading | null = null;
  private calibration: ImuAxisCalibration | null = null;
  private started = false;
  private startPromise: Promise<boolean> | null = null;
  private operationVersion = 0;

  constructor(private readonly options: ImuServiceOptions) {}

  get latest(): ImuReading | null {
    return this.latestReading;
  }

  get isStarted(): boolean {
    return this.started;
  }

  setCalibration(calibration: ImuAxisCalibration | null): void {
    this.calibration = calibration;
  }

  resetMotion(): void {
    this.motionAnalyzer.reset();
  }

  async start(): Promise<boolean> {
    if (this.started) {
      return true;
    }
    if (this.startPromise) {
      return this.startPromise;
    }

    const operationVersion = ++this.operationVersion;
    const startPromise = this.options.evenClient.startImu(this.handleRawImu);
    this.startPromise = startPromise;
    try {
      const started = await startPromise;
      if (operationVersion !== this.operationVersion) {
        if (started) {
          await this.options.evenClient.stopImu();
        }
        return false;
      }
      this.started = started;
      this.options.onStatus?.(this.started ? "G2 IMU running." : "IMU unavailable; timed sweep active.");
      return this.started;
    } finally {
      if (this.startPromise === startPromise) {
        this.startPromise = null;
      }
    }
  }

  async stop(): Promise<void> {
    if (!this.started && !this.startPromise) {
      return;
    }
    this.operationVersion += 1;
    this.started = false;
    await this.options.evenClient.stopImu();
  }

  processRaw(raw: RawImuVector, timestamp = this.options.now?.() ?? Date.now()): ImuReading | null {
    const sample = toFiniteImuSample(raw, timestamp);
    if (!sample) {
      this.motionAnalyzer.invalid();
      return null;
    }

    const reading: ImuReading = {
      ...sample,
      motion: this.motionAnalyzer.update(sample),
      calibratedProgress: calibratedAxisProgress(sample, this.calibration)
    };
    this.latestReading = reading;
    this.options.onReading(reading);
    return reading;
  }

  private readonly handleRawImu: RawImuHandler = (raw) => {
    this.processRaw(raw);
  };
}
