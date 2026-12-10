import type { DirectionSceneDescriptor } from "./direction-scene";
import { directionSceneSignature } from "./scene-signature";
import {
  DIRECTION_IMAGE_HEIGHT,
  DIRECTION_IMAGE_WIDTH,
  LOGICAL_PIXEL_SCALE,
  addChevron,
  addRelativeRadar,
  addRect,
  addSoundWaves,
  addTarget,
  type PixelDrawOperation,
  type PixelTone
} from "./scene-assets";

export interface DirectionSceneAsset {
  readonly signature: string;
  readonly dataUrl: string;
  readonly bytes: Uint8Array;
}

const ASSET_CACHE = new Map<string, DirectionSceneAsset>();
const PALETTE: Readonly<Record<PixelTone, string>> = {
  1: "#80ff9c",
  2: "#42b968",
  3: "#1e6639"
};

export function buildDirectionSceneOperations(
  descriptor: DirectionSceneDescriptor
): readonly PixelDrawOperation[] {
  const operations: PixelDrawOperation[] = [];
  switch (descriptor.scene) {
    case "starting":
      addTarget(operations, 12, 6, 1);
      addSoundWaves(operations, 9, 6, -1, descriptor.frame + 1, 2);
      addSoundWaves(operations, 15, 6, 1, descriptor.frame + 1, 2);
      break;
    case "calibrating-room":
      addRect(operations, 10, 3, 5, 6, 1);
      addRect(operations, 11, 9, 3, 2, 2);
      for (let index = descriptor.frame; index < 12; index += 3) {
        addRect(operations, 2 + index * 1.5, 1 + (index % 4) * 2, 1, 1, 3);
      }
      break;
    case "ready":
      addRelativeRadar(operations, descriptor.binLevels, null, null, descriptor.resultLevelBucket, "Low", descriptor.frame);
      break;
    case "turn-left":
    case "movement-detected":
      addRelativeRadar(operations, descriptor.binLevels, null, null, descriptor.resultLevelBucket, "Low", descriptor.frame);
      addChevron(operations, 7, 5, -1, 1);
      addChevron(operations, 11, 5, -1, descriptor.scene === "movement-detected" ? 1 : 2);
      addRect(operations, 12 - descriptor.orientationBucket * 2, 8, 2, 2, 1);
      if (descriptor.scene === "movement-detected") addRect(operations, 13, 8, 3, 1, 2);
      break;
    case "left-reached":
      addRelativeRadar(operations, descriptor.binLevels, null, null, descriptor.resultLevelBucket, "Low", descriptor.frame);
      addTarget(operations, 3, 8, 1);
      addRect(operations, 7, 7, 4, 3, 2);
      break;
    case "hold-left":
      addRelativeRadar(operations, descriptor.binLevels, null, null, descriptor.resultLevelBucket, "Low", descriptor.frame);
      addTarget(operations, 3, 8, 1);
      for (let index = 0; index <= descriptor.holdBucket; index += 1) {
        addRect(operations, 7 + index * 3, 7, 2, 2, index === descriptor.holdBucket ? 1 : 2);
      }
      break;
    case "sweep-right":
      addRelativeRadar(
        operations,
        descriptor.binLevels,
        descriptor.currentBinIndex,
        descriptor.strongestBinIndex,
        descriptor.resultLevelBucket,
        "Low",
        descriptor.frame
      );
      addChevron(operations, 20, 9, 1, descriptor.currentBinIndex >= 4 ? 1 : 2);
      break;
    case "wrong-way":
      addRelativeRadar(
        operations,
        descriptor.binLevels,
        descriptor.currentBinIndex,
        descriptor.strongestBinIndex,
        descriptor.resultLevelBucket,
        "Low",
        descriptor.frame
      );
      addChevron(operations, 19, 4, 1, 1);
      addChevron(operations, 9, 4, -1, 3);
      addRect(operations, 12, 2, 2, 7, 2);
      break;
    case "result": {
      const directionIndex = directionIndexFor(descriptor.resultDirection);
      addRelativeRadar(
        operations,
        descriptor.binLevels,
        directionIndex,
        descriptor.strongestBinIndex ?? directionIndex,
        descriptor.resultLevelBucket,
        descriptor.confidence,
        descriptor.frame
      );
      break;
    }
    case "no-clear-direction":
      addRelativeRadar(operations, [45, 60, 45, 60, 45, 60, 45, 60, 45], null, null, descriptor.resultLevelBucket, "Low", descriptor.frame);
      addRect(operations, 11, 4, 3, 3, 1);
      addRect(operations, 12, 7, 1, 2, 1);
      break;
    case "microphone-error":
      addRect(operations, 9, 2, 6, 7, 2);
      addRect(operations, 11, 9, 2, 2, 2);
      for (let index = 0; index < 8; index += 1) addRect(operations, 7 + index, 9 - index, 2, 2, 1);
      break;
    case "resuming":
      addTarget(operations, 12, 6, 2);
      addChevron(operations, descriptor.frame === 0 ? 6 : 17, 6, 1, 1);
      addRect(operations, 5, 2, 14, 1, 3);
      addRect(operations, 5, 9, 14, 1, 3);
      break;
  }
  return Object.freeze(operations);
}

export function paintDirectionScene(
  canvas: HTMLCanvasElement,
  descriptor: DirectionSceneDescriptor
): boolean {
  canvas.width = DIRECTION_IMAGE_WIDTH;
  canvas.height = DIRECTION_IMAGE_HEIGHT;
  const context = canvas.getContext("2d");
  if (!context) return false;
  context.imageSmoothingEnabled = false;
  context.fillStyle = "#000000";
  context.fillRect(0, 0, canvas.width, canvas.height);
  for (const operation of buildDirectionSceneOperations(descriptor)) {
    context.fillStyle = PALETTE[operation.tone];
    context.fillRect(
      operation.x * LOGICAL_PIXEL_SCALE,
      operation.y * LOGICAL_PIXEL_SCALE,
      operation.width * LOGICAL_PIXEL_SCALE,
      operation.height * LOGICAL_PIXEL_SCALE
    );
  }
  return true;
}

export function createDirectionSceneAsset(
  descriptor: DirectionSceneDescriptor
): DirectionSceneAsset | null {
  const signature = directionSceneSignature(descriptor);
  const cached = ASSET_CACHE.get(signature);
  if (cached) return cached;
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  if (!paintDirectionScene(canvas, descriptor)) return null;
  const dataUrl = canvas.toDataURL("image/png");
  const asset = Object.freeze({ signature, dataUrl, bytes: dataUrlToBytes(dataUrl) });
  ASSET_CACHE.set(signature, asset);
  return asset;
}

function directionIndexFor(direction: DirectionSceneDescriptor["resultDirection"]): number {
  switch (direction) {
    case "Far left": return 0;
    case "Left": return 1;
    case "Slight left": return 3;
    case "Centre": return 4;
    case "Slight right": return 5;
    case "Right": return 7;
    case "Far right": return 8;
    default: return 4;
  }
}

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}
