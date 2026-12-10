import { describe, expect, it } from "vitest";
import { createInitialEchoCompassState, type EchoCompassState } from "../src/compass/compass-state";
import { createSweepVisualState } from "../src/compass/sweep-visual-state";
import type { DirectionSceneDescriptor, EchoCompassVisualScene } from "../src/visual/direction-scene";
import { selectDirectionScene } from "../src/visual/direction-scene-selection";
import { buildDirectionSceneOperations, createDirectionSceneAsset } from "../src/visual/pixel-direction-renderer";
import { directionSceneSignature } from "../src/visual/scene-signature";
import { holdProgressBucket, orientationProgressBucket, scanProgressBin, sceneFrame } from "../src/visual/visual-update-policy";

const SCENES: readonly EchoCompassVisualScene[] = [
  "starting", "calibrating-room", "ready", "turn-left", "movement-detected",
  "left-reached", "hold-left", "sweep-right", "wrong-way", "result",
  "no-clear-direction", "microphone-error", "resuming"
];

describe("procedural direction visuals", () => {
  it("draws every scene deterministically inside the 24 by 12 logical grid", () => {
    for (const scene of SCENES) {
      const descriptor = makeDescriptor(scene);
      const first = buildDirectionSceneOperations(descriptor);
      const second = buildDirectionSceneOperations(descriptor);
      expect(first).toEqual(second);
      expect(first.length).toBeGreaterThan(0);
      for (const operation of first) {
        expect(operation.x).toBeGreaterThanOrEqual(0);
        expect(operation.y).toBeGreaterThanOrEqual(0);
        expect(operation.x + operation.width).toBeLessThanOrEqual(24);
        expect(operation.y + operation.height).toBeLessThanOrEqual(12);
        expect([1, 2, 3]).toContain(operation.tone);
      }
    }
  });

  it("uses deterministic signatures that change with progress and result direction", () => {
    const base = makeDescriptor("turn-left");
    expect(directionSceneSignature(base)).toBe(directionSceneSignature({ ...base }));
    expect(directionSceneSignature(base)).not.toBe(directionSceneSignature({ ...base, orientationBucket: 3 }));

    const result = makeDescriptor("result");
    expect(directionSceneSignature({ ...result, resultDirection: "Left" })).not.toBe(
      directionSceneSignature({ ...result, resultDirection: "Right" })
    );
  });

  it("adds bounded sound-wave detail to the ready scene as live level rises", () => {
    const ready = makeDescriptor("ready");
    const quiet = buildDirectionSceneOperations({ ...ready, resultLevelBucket: 0 });
    const heard = buildDirectionSceneOperations({ ...ready, resultLevelBucket: 1 });
    const loud = buildDirectionSceneOperations({ ...ready, resultLevelBucket: 3 });

    expect(heard.length).toBeGreaterThan(quiet.length);
    expect(loud.length).toBeGreaterThan(heard.length);
    expect(loud.every((operation) => operation.x + operation.width <= 24)).toBe(true);
    expect(loud.every((operation) => operation.y + operation.height <= 12)).toBe(true);
  });

  it("maps progress to five orientation, three hold and nine scan buckets", () => {
    expect([0, 1, 2, 3, 4].map((value) => orientationProgressBucket(value / 4))).toEqual([0, 1, 2, 3, 4]);
    expect([0, 0.5, 1].map(holdProgressBucket)).toEqual([0, 1, 2]);
    expect(Array.from({ length: 9 }, (_, index) => scanProgressBin(index / 8))).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it("only animates the live radar when it has a meaningful sound level", () => {
    expect(sceneFrame("ready", 500, 0)).toBe(0);
    expect(sceneFrame("ready", 500, 2)).toBe(1);
    expect(sceneFrame("result", 1000, 2)).toBe(0);
  });

  it("normalizes immutable nine-bin visual state", () => {
    const visual = createSweepVisualState({
      orientationProgress: 4,
      holdProgress: -1,
      currentBinIndex: 99,
      strongestBinIndex: -4,
      binLevels: [-5, 50, 200]
    });

    expect(visual.orientationProgress).toBe(1);
    expect(visual.holdProgress).toBe(0);
    expect(visual.currentBinIndex).toBe(8);
    expect(visual.strongestBinIndex).toBe(0);
    expect(visual.binLevels).toHaveLength(9);
    expect(visual.binLevels.slice(0, 3)).toEqual([0, 50, 100]);
    expect(Object.isFrozen(visual)).toBe(true);
    expect(Object.isFrozen(visual.binLevels)).toBe(true);
  });

  it("selects movement, wrong-way and error scenes from engine state", () => {
    const initial = createInitialEchoCompassState();
    expect(selectDirectionScene(withPhase(initial, "orienting-left", { movementAcknowledged: true })).scene).toBe("movement-detected");
    expect(selectDirectionScene(withPhase(initial, "scanning", { wrongWayDetected: true })).scene).toBe("wrong-way");
    expect(selectDirectionScene(withPhase(initial, "microphone-unavailable")).scene).toBe("microphone-error");
  });

  it("returns null safely when document/canvas is unavailable", () => {
    expect(createDirectionSceneAsset(makeDescriptor("ready"))).toBeNull();
  });

  it("falls back safely when a WebView has no 2D canvas context", () => {
    Object.defineProperty(globalThis, "document", {
      configurable: true,
      value: {
        createElement: () => ({
          width: 0,
          height: 0,
          getContext: () => null,
          toDataURL: () => {
            throw new Error("A context-free canvas must not be encoded");
          }
        })
      }
    });
    try {
      expect(createDirectionSceneAsset(makeDescriptor("starting"))).toBeNull();
    } finally {
      Reflect.deleteProperty(globalThis, "document");
    }
  });
});

function makeDescriptor(scene: EchoCompassVisualScene): DirectionSceneDescriptor {
  return {
    scene,
    frame: 0,
    orientationBucket: 1,
    holdBucket: 1,
    currentBinIndex: 4,
    strongestBinIndex: 5,
    binLevels: [10, 20, 30, 40, 50, 80, 30, 20, 10],
    resultDirection: "Right",
    confidence: "Medium",
    resultLevelBucket: 2
  };
}

function withPhase(
  state: EchoCompassState,
  phase: EchoCompassState["phase"],
  visualChanges: Parameters<typeof createSweepVisualState>[0] = {}
): EchoCompassState {
  return { ...state, phase, visual: createSweepVisualState(visualChanges) };
}
