import type { EchoCompassState } from "../compass/compass-state";
import type { DirectionLabel } from "../compass/compass-state";
import type { DirectionSceneDescriptor, EchoCompassVisualScene } from "./direction-scene";
import {
  holdProgressBucket,
  orientationProgressBucket,
  resultLevelBucket,
  sceneFrame
} from "./visual-update-policy";

export function selectDirectionScene(
  state: EchoCompassState,
  now = Date.now()
): DirectionSceneDescriptor {
  const scene = sceneForState(state);
  const result = state.lastScanResult;
  const levelBucket = resultLevelBucket(result?.levelPercent ?? state.live.relativeLevelPercent);
  return Object.freeze({
    scene,
    frame: sceneFrame(scene, now, levelBucket),
    orientationBucket: orientationProgressBucket(state.visual.orientationProgress),
    holdBucket: holdProgressBucket(state.visual.holdProgress),
    currentBinIndex: state.visual.currentBinIndex,
    strongestBinIndex: state.visual.strongestBinIndex,
    binLevels: Object.freeze([...state.visual.binLevels]),
    resultDirection: result?.direction === "No clear direction"
      ? null
      : (result?.direction as DirectionLabel | undefined) ?? null,
    confidence: result?.confidence ?? "Low",
    resultLevelBucket: levelBucket
  });
}

function sceneForState(state: EchoCompassState): EchoCompassVisualScene {
  switch (state.phase) {
    case "booting":
    case "starting-microphone":
      return "starting";
    case "calibrating-noise":
      return "calibrating-room";
    case "ready":
      return "ready";
    case "orienting-left":
      return state.visual.movementAcknowledged ? "movement-detected" : "turn-left";
    case "left-reached":
      return "left-reached";
    case "holding-left":
      return "hold-left";
    case "scanning":
      return state.visual.wrongWayDetected ? "wrong-way" : "sweep-right";
    case "result":
      return "result";
    case "no-clear-direction":
      return "no-clear-direction";
    case "microphone-unavailable":
    case "error":
      return "microphone-error";
    case "suspended":
    case "resuming":
    case "exit-requested":
      return "resuming";
  }
}
