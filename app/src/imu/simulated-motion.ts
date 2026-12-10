import type { ImuSample } from "./imu-types";

export type SimulatedMotionPreset =
  | "no-movement"
  | "smooth-sweep"
  | "fast-sweep"
  | "jerky-sweep"
  | "incomplete-sweep"
  | "invalid-data";

export function createSimulatedMotion(
  preset: SimulatedMotionPreset,
  startTime = 0,
  durationMs = 5000,
  sampleCount = 51
): Array<ImuSample | null> {
  return Array.from({ length: sampleCount }, (_, index) => {
    const progress = sampleCount <= 1 ? 0 : index / (sampleCount - 1);
    const timestamp = startTime + progress * durationMs;
    if (preset === "invalid-data" && index % 4 === 0) {
      return null;
    }

    let x = 0;
    switch (preset) {
      case "no-movement":
        x = 0.2;
        break;
      case "smooth-sweep":
        x = -1 + progress * 2;
        break;
      case "fast-sweep":
        x = progress < 0.25 ? -1 + progress * 8 : 1;
        break;
      case "jerky-sweep":
        x = -1 + progress * 2 + (index % 10 === 0 ? 2.5 : 0);
        break;
      case "incomplete-sweep":
        x = -1 + progress * 0.7;
        break;
      default:
        x = progress;
    }
    return {
      timestamp,
      x,
      y: preset === "no-movement" ? 0 : Math.sin(progress * Math.PI) * 0.04,
      z: preset === "no-movement" ? 0 : Math.cos(progress * Math.PI) * 0.03
    };
  });
}
