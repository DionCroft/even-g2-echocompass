import type { ConfidenceLevel, DirectionLabel } from "../compass/compass-state";

export type EchoCompassVisualScene =
  | "starting"
  | "calibrating-room"
  | "ready"
  | "turn-left"
  | "movement-detected"
  | "left-reached"
  | "hold-left"
  | "sweep-right"
  | "wrong-way"
  | "result"
  | "no-clear-direction"
  | "microphone-error"
  | "resuming";

export interface DirectionSceneDescriptor {
  readonly scene: EchoCompassVisualScene;
  readonly frame: 0 | 1;
  readonly orientationBucket: 0 | 1 | 2 | 3 | 4;
  readonly holdBucket: 0 | 1 | 2;
  readonly currentBinIndex: number;
  readonly strongestBinIndex: number | null;
  readonly binLevels: readonly number[];
  readonly resultDirection: DirectionLabel | null;
  readonly confidence: ConfidenceLevel;
  readonly resultLevelBucket: 0 | 1 | 2 | 3;
}
