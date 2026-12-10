import type { ConfidenceLevel, DirectionLabel, ScanDirection } from "./compass-state";

/**
 * A small, wearer-relative view of the scan. It deliberately has no cardinal
 * labels: the current SDK does not expose a compass heading or microphone-array
 * direction of arrival.
 */
export const relativeRadarLabels = ["FL", "L", "C", "R", "FR"] as const;
export type RelativeRadarSector = 0 | 1 | 2 | 3 | 4;

const METER_SEGMENTS = 13;

export function radarSectorForBin(binIndex: number): RelativeRadarSector {
  const bounded = Math.max(0, Math.min(8, Math.round(binIndex)));
  if (bounded <= 1) return 0;
  if (bounded <= 3) return 1;
  if (bounded === 4) return 2;
  if (bounded <= 6) return 3;
  return 4;
}

export function radarSectorForDirection(direction: ScanDirection | null | undefined): RelativeRadarSector | null {
  switch (direction) {
    case "Far left": return 0;
    case "Left":
    case "Slight left": return 1;
    case "Centre": return 2;
    case "Slight right":
    case "Right": return 3;
    case "Far right": return 4;
    default: return null;
  }
}

export function radarBinForDirection(direction: DirectionLabel | null | undefined): number | null {
  switch (direction) {
    case "Far left": return 0;
    case "Left": return 1;
    case "Slight left": return 3;
    case "Centre": return 4;
    case "Slight right": return 5;
    case "Right": return 7;
    case "Far right": return 8;
    default: return null;
  }
}

export function renderRelativeRadarLabels(): string {
  return "  FL   L   C   R   FR";
}

export function renderRelativeRadarDots(
  activeSector: RelativeRadarSector | null,
  marker = "*"
): string {
  return [0, 1, 2, 3, 4]
    .map((sector) => sector === activeSector ? marker : ".")
    .join("   ");
}

/**
 * Renders a fixed-width relative direction strip. The # is the strongest scan
 * sector; the = halo intentionally grows as confidence falls to show uncertainty.
 */
export function renderRelativeRadarMeter(
  sector: RelativeRadarSector | null,
  confidence: ConfidenceLevel = "Low",
  liveLevelPercent = 0
): string {
  if (sector === null) return "[------?------]";

  const markerIndex = Math.round((sector / 4) * (METER_SEGMENTS - 1));
  const confidenceRadius = confidence === "High" ? 1 : confidence === "Medium" ? 2 : 3;
  const pulseRadius = liveLevelPercent >= 75 ? 2 : liveLevelPercent >= 35 ? 1 : 0;
  const radius = Math.max(confidenceRadius, pulseRadius);
  const segments = Array.from({ length: METER_SEGMENTS }, (_, index) => {
    if (index === markerIndex) return "#";
    return Math.abs(index - markerIndex) <= radius ? "=" : "-";
  });
  return `[${segments.join("")}]`;
}

/** A centre-origin pulse for Ready and Scan states; it is not a source bearing. */
export function renderLiveRadarMeter(liveLevelPercent: number): string {
  const markerIndex = Math.floor(METER_SEGMENTS / 2);
  const radius = liveLevelPercent >= 75 ? 3 : liveLevelPercent >= 35 ? 2 : liveLevelPercent >= 8 ? 1 : 0;
  const segments = Array.from({ length: METER_SEGMENTS }, (_, index) => {
    if (index === markerIndex) return "o";
    return Math.abs(index - markerIndex) <= radius ? "=" : "-";
  });
  return `[${segments.join("")}]`;
}

export function formatRelativeDirection(direction: ScanDirection | null | undefined): string {
  return direction && direction !== "No clear direction" ? direction : "No clear direction";
}
