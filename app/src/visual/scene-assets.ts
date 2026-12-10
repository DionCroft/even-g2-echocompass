export type PixelTone = 1 | 2 | 3;

export interface PixelDrawOperation {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly tone: PixelTone;
}

export const LOGICAL_WIDTH = 24;
export const LOGICAL_HEIGHT = 12;
export const LOGICAL_PIXEL_SCALE = 10;
export const DIRECTION_IMAGE_WIDTH = LOGICAL_WIDTH * LOGICAL_PIXEL_SCALE;
export const DIRECTION_IMAGE_HEIGHT = LOGICAL_HEIGHT * LOGICAL_PIXEL_SCALE;

const RADAR_ORIGIN_X = 12;
const RADAR_ORIGIN_Y = 9;
const RADAR_SECTOR_POINTS = Object.freeze([
  { x: 2, y: 7 },
  { x: 4, y: 5 },
  { x: 7, y: 3 },
  { x: 10, y: 2 },
  { x: 12, y: 1 },
  { x: 14, y: 2 },
  { x: 17, y: 3 },
  { x: 20, y: 5 },
  { x: 22, y: 7 }
]);

export function addRect(
  operations: PixelDrawOperation[],
  x: number,
  y: number,
  width: number,
  height: number,
  tone: PixelTone
): void {
  const left = Math.max(0, Math.round(x));
  const top = Math.max(0, Math.round(y));
  const right = Math.min(LOGICAL_WIDTH, Math.round(x + width));
  const bottom = Math.min(LOGICAL_HEIGHT, Math.round(y + height));
  if (right <= left || bottom <= top) return;
  operations.push(Object.freeze({ x: left, y: top, width: right - left, height: bottom - top, tone }));
}

export function addChevron(
  operations: PixelDrawOperation[],
  centerX: number,
  centerY: number,
  direction: -1 | 1,
  tone: PixelTone
): void {
  addRect(operations, centerX, centerY - 2, 2, 2, tone);
  addRect(operations, centerX + direction * 2, centerY, 2, 2, tone);
  addRect(operations, centerX, centerY + 2, 2, 2, tone);
}

export function addTarget(
  operations: PixelDrawOperation[],
  x: number,
  y: number,
  tone: PixelTone
): void {
  addRect(operations, x - 2, y - 2, 5, 5, tone);
  addRect(operations, x - 1, y - 1, 3, 3, 3);
  addRect(operations, x, y, 1, 1, 1);
}

export function addDirectionBins(
  operations: PixelDrawOperation[],
  levels: readonly number[],
  current: number,
  strongest: number | null
): void {
  for (let index = 0; index < 9; index += 1) {
    const level = levels[index] ?? 0;
    const height = level >= 70 ? 4 : level >= 35 ? 3 : level > 0 ? 2 : 1;
    const tone: PixelTone = index === strongest ? 1 : index === current ? 2 : 3;
    addRect(operations, 3 + index * 2, 11 - height, 1, height, tone);
  }
}

/**
 * Draws an honest relative acoustic radar. The arc is tied to the wearer's
 * sweep (left -> ahead -> right), not to North/East/South/West.
 */
export function addRelativeRadar(
  operations: PixelDrawOperation[],
  levels: readonly number[],
  currentBinIndex: number | null,
  strongestBinIndex: number | null,
  liveLevelBucket: number,
  confidence: "Low" | "Medium" | "High",
  frame: 0 | 1
): void {
  addRadarFrame(operations);

  const strongest = normalizedRadarIndex(strongestBinIndex);
  const current = normalizedRadarIndex(currentBinIndex);
  for (let index = 0; index < RADAR_SECTOR_POINTS.length; index += 1) {
    const point = RADAR_SECTOR_POINTS[index];
    const level = levels[index] ?? 0;
    const tone: PixelTone = index === strongest
      ? 1
      : index === current || level >= 45
        ? 2
        : 3;
    const size = index === strongest ? 2 : level >= 70 ? 2 : 1;
    addRect(operations, point.x, point.y, size, size, tone);
  }

  if (strongest !== null) {
    addRadarWedge(operations, strongest, 1);
    addRadarConfidence(operations, confidence);
  } else if (current !== null) {
    addPixelLine(operations, RADAR_ORIGIN_X, RADAR_ORIGIN_Y - 1, RADAR_SECTOR_POINTS[current].x, RADAR_SECTOR_POINTS[current].y + 1, 2);
  }

  addRadarPulse(operations, liveLevelBucket, frame);
  addTarget(operations, RADAR_ORIGIN_X, RADAR_ORIGIN_Y, strongest === null ? 2 : 1);
}

export function addSoundWaves(
  operations: PixelDrawOperation[],
  x: number,
  y: number,
  direction: -1 | 1,
  count: number,
  tone: PixelTone
): void {
  for (let index = 0; index < count; index += 1) {
    const offset = direction * (index * 2 + 1);
    addRect(operations, x + offset, y - index - 1, 1, (index + 1) * 2 + 1, tone);
  }
}

export function addArrow(
  operations: PixelDrawOperation[],
  directionIndex: number,
  tone: PixelTone
): void {
  const horizontal = directionIndex < 4 ? -1 : directionIndex > 4 ? 1 : 0;
  const verticalOffset = Math.abs(directionIndex - 4) >= 3 ? 2 : Math.abs(directionIndex - 4) >= 1 ? 1 : 0;
  if (horizontal === 0) {
    addRect(operations, 10, 2, 5, 7, tone);
    addRect(operations, 8, 2, 9, 3, tone);
    return;
  }
  const y = 5 + (directionIndex % 2 === 0 ? 0 : verticalOffset);
  addRect(operations, 6, y, 12, 2, tone);
  addChevron(operations, horizontal < 0 ? 4 : 18, y, horizontal, tone);
}

function addRadarFrame(operations: PixelDrawOperation[]): void {
  // A compact front-facing semicircle with an explicit top "ahead" pointer.
  addRect(operations, 11, 0, 3, 1, 3);
  addRect(operations, 12, 1, 1, 1, 3);
  addPixelLine(operations, 1, 8, 4, 5, 3);
  addPixelLine(operations, 4, 5, 7, 3, 3);
  addPixelLine(operations, 7, 3, 10, 2, 3);
  addPixelLine(operations, 10, 2, 12, 1, 3);
  addPixelLine(operations, 12, 1, 14, 2, 3);
  addPixelLine(operations, 14, 2, 17, 3, 3);
  addPixelLine(operations, 17, 3, 20, 5, 3);
  addPixelLine(operations, 20, 5, 23, 8, 3);
  addRect(operations, 1, 8, 2, 1, 3);
  addRect(operations, 21, 8, 2, 1, 3);
}

function addRadarWedge(operations: PixelDrawOperation[], binIndex: number, tone: PixelTone): void {
  const point = RADAR_SECTOR_POINTS[binIndex];
  addPixelLine(operations, RADAR_ORIGIN_X, RADAR_ORIGIN_Y - 1, point.x, point.y + 1, 2);
  const neighbour = RADAR_SECTOR_POINTS[Math.max(0, Math.min(RADAR_SECTOR_POINTS.length - 1, binIndex + (binIndex < 4 ? 1 : -1)))];
  addPixelLine(operations, RADAR_ORIGIN_X, RADAR_ORIGIN_Y - 1, neighbour.x, neighbour.y + 1, 3);
  addRect(operations, point.x - 1, point.y - 1, 3, 3, tone);
}

function addRadarConfidence(operations: PixelDrawOperation[], confidence: "Low" | "Medium" | "High"): void {
  const count = confidence === "High" ? 3 : confidence === "Medium" ? 2 : 1;
  for (let index = 0; index < count; index += 1) {
    addRect(operations, 9 - index, 10 - index, 1, 1, index === count - 1 ? 1 : 2);
    addRect(operations, 15 + index, 10 - index, 1, 1, index === count - 1 ? 1 : 2);
  }
}

function addRadarPulse(operations: PixelDrawOperation[], bucket: number, frame: 0 | 1): void {
  const count = Math.max(0, Math.min(3, Math.round(bucket)));
  const animatedCount = count === 0 ? 0 : Math.max(1, count - (frame === 0 ? 0 : 1));
  for (let index = 0; index < animatedCount; index += 1) {
    const offset = 2 + index * 2;
    const tone: PixelTone = index === 0 ? 1 : 2;
    addRect(operations, RADAR_ORIGIN_X - offset, RADAR_ORIGIN_Y - 1, 1, 2, tone);
    addRect(operations, RADAR_ORIGIN_X + offset, RADAR_ORIGIN_Y - 1, 1, 2, tone);
  }
}

function addPixelLine(
  operations: PixelDrawOperation[],
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  tone: PixelTone
): void {
  let x = Math.round(fromX);
  let y = Math.round(fromY);
  const targetX = Math.round(toX);
  const targetY = Math.round(toY);
  const deltaX = Math.abs(targetX - x);
  const stepX = x < targetX ? 1 : -1;
  const deltaY = -Math.abs(targetY - y);
  const stepY = y < targetY ? 1 : -1;
  let error = deltaX + deltaY;

  while (true) {
    addRect(operations, x, y, 1, 1, tone);
    if (x === targetX && y === targetY) break;
    const twiceError = error * 2;
    if (twiceError >= deltaY) {
      error += deltaY;
      x += stepX;
    }
    if (twiceError <= deltaX) {
      error += deltaX;
      y += stepY;
    }
  }
}

function normalizedRadarIndex(value: number | null): number | null {
  if (!Number.isFinite(value)) return null;
  return Math.max(0, Math.min(RADAR_SECTOR_POINTS.length - 1, Math.round(value as number)));
}
