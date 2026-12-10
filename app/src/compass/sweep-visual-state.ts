import { clamp, clamp01 } from "../utils/clamp";

export const SWEEP_BIN_COUNT = 9;

export interface SweepVisualState {
  readonly orientationProgress: number;
  readonly holdProgress: number;
  readonly currentBinIndex: number;
  readonly strongestBinIndex: number | null;
  readonly binLevels: readonly number[];
  readonly movementAcknowledged: boolean;
  readonly leftReached: boolean;
  readonly reverseMovementDetected: boolean;
  readonly wrongWayDetected: boolean;
}

export function createSweepVisualState(
  changes: Partial<SweepVisualState> = {}
): SweepVisualState {
  const levels = normalizeBinLevels(changes.binLevels ?? []);
  return Object.freeze({
    orientationProgress: clamp01(changes.orientationProgress ?? 0),
    holdProgress: clamp01(changes.holdProgress ?? 0),
    currentBinIndex: clamp(
      Math.round(changes.currentBinIndex ?? 0),
      0,
      SWEEP_BIN_COUNT - 1
    ),
    strongestBinIndex: normalizeBinIndex(changes.strongestBinIndex),
    binLevels: levels,
    movementAcknowledged: changes.movementAcknowledged ?? false,
    leftReached: changes.leftReached ?? false,
    reverseMovementDetected: changes.reverseMovementDetected ?? false,
    wrongWayDetected: changes.wrongWayDetected ?? false
  });
}

export function normalizeBinLevels(values: readonly number[]): readonly number[] {
  const levels = Array.from({ length: SWEEP_BIN_COUNT }, (_, index) =>
    clamp(Number.isFinite(values[index]) ? values[index] : 0, 0, 100)
  );
  return Object.freeze(levels);
}

function normalizeBinIndex(value: number | null | undefined): number | null {
  if (!Number.isFinite(value)) {
    return null;
  }
  return clamp(Math.round(value as number), 0, SWEEP_BIN_COUNT - 1);
}
