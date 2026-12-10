import { clamp01 } from "../utils/clamp";
import {
  evaluateCalibration,
  type CalibrationEvaluation,
  type CalibrationSample,
  type CalibrationStage
} from "./calibration-quality";
import type { ImuSample } from "./imu-types";

export type CalibrationSessionStage = "idle" | CalibrationStage | "complete";

export interface CalibrationSessionStatus {
  readonly active: boolean;
  readonly stage: CalibrationSessionStage;
  readonly progress: number;
  readonly sampleCount: number;
  readonly message: string;
  readonly evaluation: CalibrationEvaluation | null;
}

const STILL_DURATION_MS = 2000;
const SWEEP_DURATION_MS = 5000;
const TOTAL_DURATION_MS = STILL_DURATION_MS + SWEEP_DURATION_MS * 2;

export class CalibrationSession {
  private startedAt: number | null = null;
  private readonly samples: CalibrationSample[] = [];
  private evaluation: CalibrationEvaluation | null = null;

  start(timestamp = Date.now()): void {
    this.startedAt = timestamp;
    this.samples.length = 0;
    this.evaluation = null;
  }

  cancel(): void {
    this.startedAt = null;
    this.samples.length = 0;
    this.evaluation = null;
  }

  addSample(sample: ImuSample): void {
    if (this.startedAt === null || this.evaluation) {
      return;
    }
    const stage = stageAt(sample.timestamp - this.startedAt);
    if (stage === "complete") {
      this.finish(sample.timestamp);
      return;
    }
    this.samples.push({
      ...sample,
      stage,
      progress: stageProgress(stage, sample.timestamp - this.startedAt)
    });
  }

  tick(timestamp = Date.now()): CalibrationSessionStatus {
    if (this.startedAt !== null && !this.evaluation && timestamp - this.startedAt >= TOTAL_DURATION_MS) {
      this.finish(timestamp);
    }
    return this.status(timestamp);
  }

  finish(timestamp = Date.now()): CalibrationEvaluation {
    this.evaluation = evaluateCalibration(this.samples, timestamp);
    return this.evaluation;
  }

  status(timestamp = Date.now()): CalibrationSessionStatus {
    if (this.startedAt === null) {
      return {
        active: false,
        stage: "idle",
        progress: 0,
        sampleCount: this.samples.length,
        message: "Calibration not started",
        evaluation: this.evaluation
      };
    }
    if (this.evaluation) {
      return {
        active: false,
        stage: "complete",
        progress: 1,
        sampleCount: this.samples.length,
        message: this.evaluation.message,
        evaluation: this.evaluation
      };
    }
    const elapsed = timestamp - this.startedAt;
    const stage = stageAt(elapsed);
    return {
      active: true,
      stage,
      progress: clamp01(elapsed / TOTAL_DURATION_MS),
      sampleCount: this.samples.length,
      message: stageMessage(stage),
      evaluation: null
    };
  }

  toJson(): string {
    return JSON.stringify(this.samples, null, 2);
  }

  toCsv(): string {
    const rows = ["timestamp,x,y,z,stage,progress"];
    for (const sample of this.samples) {
      rows.push(
        [sample.timestamp, sample.x, sample.y, sample.z, sample.stage, sample.progress.toFixed(4)].join(",")
      );
    }
    return rows.join("\n");
  }
}

function stageAt(elapsedMs: number): CalibrationStage | "complete" {
  if (elapsedMs < STILL_DURATION_MS) {
    return "still";
  }
  if (elapsedMs < STILL_DURATION_MS + SWEEP_DURATION_MS) {
    return "left-to-right";
  }
  if (elapsedMs < TOTAL_DURATION_MS) {
    return "right-to-left";
  }
  return "complete";
}

function stageProgress(stage: CalibrationStage, elapsedMs: number): number {
  switch (stage) {
    case "still":
      return clamp01(elapsedMs / STILL_DURATION_MS);
    case "left-to-right":
      return clamp01((elapsedMs - STILL_DURATION_MS) / SWEEP_DURATION_MS);
    case "right-to-left":
      return clamp01((elapsedMs - STILL_DURATION_MS - SWEEP_DURATION_MS) / SWEEP_DURATION_MS);
  }
}

function stageMessage(stage: CalibrationStage | "complete"): string {
  switch (stage) {
    case "still":
      return "Stay centred and still";
    case "left-to-right":
      return "Sweep slowly left to right";
    case "right-to-left":
      return "Sweep slowly right to left";
    case "complete":
      return "Evaluating calibration";
  }
}

