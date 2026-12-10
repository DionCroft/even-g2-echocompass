import type { DirectionSceneDescriptor } from "./direction-scene";

export function directionSceneSignature(scene: DirectionSceneDescriptor): string {
  const levels = scene.binLevels.map((level) => Math.round(level / 20)).join("");
  return [
    scene.scene,
    scene.frame,
    scene.orientationBucket,
    scene.holdBucket,
    scene.currentBinIndex,
    scene.strongestBinIndex ?? "none",
    levels,
    scene.resultDirection ?? "none",
    scene.confidence,
    scene.resultLevelBucket
  ].join(":");
}
