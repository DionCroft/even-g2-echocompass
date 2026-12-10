import { clamp } from "../utils/clamp";
import type { EchoCompassVisualScene } from "./direction-scene";

export const VISUAL_UPDATE_INTERVAL_MS = 500;

export function orientationProgressBucket(progress: number): 0 | 1 | 2 | 3 | 4 {
  return clamp(Math.round(progress * 4), 0, 4) as 0 | 1 | 2 | 3 | 4;
}

export function holdProgressBucket(progress: number): 0 | 1 | 2 {
  return clamp(Math.round(progress * 2), 0, 2) as 0 | 1 | 2;
}

export function scanProgressBin(progress: number): number {
  return clamp(Math.floor(progress * 9), 0, 8);
}

export function resultLevelBucket(levelPercent: number): 0 | 1 | 2 | 3 {
  if (levelPercent >= 75) return 3;
  if (levelPercent >= 45) return 2;
  if (levelPercent >= 15) return 1;
  return 0;
}

export function sceneFrame(
  scene: EchoCompassVisualScene,
  now: number,
  liveLevelBucket = 0
): 0 | 1 {
  const animated = scene === "starting" ||
    scene === "calibrating-room" ||
    scene === "resuming" ||
    (liveLevelBucket > 0 && ["ready", "sweep-right", "result", "no-clear-direction"].includes(scene));
  if (animated) {
    return Math.floor(now / VISUAL_UPDATE_INTERVAL_MS) % 2 as 0 | 1;
  }
  return 0;
}
