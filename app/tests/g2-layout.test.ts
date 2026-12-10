import { describe, expect, it } from "vitest";
import {
  DIRECTION_CONTAINER_BOUNDS,
  DIRECTION_CONTAINER_HEIGHT,
  DIRECTION_CONTAINER_WIDTH,
  MAIN_CONTAINER_BOUNDS,
  containersOverlap,
  createEchoCompassStartupPage
} from "../src/even/g2-layout";

describe("G2 two-container layout", () => {
  it("creates one empty image placeholder and one event-capturing text container", () => {
    const page = createEchoCompassStartupPage("EchoCompass\nStarting...");

    expect(page.containerTotalNum).toBe(2);
    expect(page.textObject).toHaveLength(1);
    expect(page.imageObject).toHaveLength(1);
    expect(page.textObject?.[0].containerID).toBe(1);
    expect(page.textObject?.[0].containerName).toBe("main");
    expect(page.textObject?.[0].isEventCapture).toBe(1);
    expect(page.imageObject?.[0].containerID).toBe(2);
    expect(page.imageObject?.[0].containerName).toBe("direction-view");
    expect("imageData" in (page.imageObject?.[0] ?? {})).toBe(false);
  });

  it("uses a 240 by 120 image within the display without overlapping text", () => {
    expect(DIRECTION_CONTAINER_WIDTH).toBe(240);
    expect(DIRECTION_CONTAINER_HEIGHT).toBe(120);
    expect(DIRECTION_CONTAINER_BOUNDS.x + DIRECTION_CONTAINER_BOUNDS.width).toBeLessThanOrEqual(576);
    expect(DIRECTION_CONTAINER_BOUNDS.y + DIRECTION_CONTAINER_BOUNDS.height).toBeLessThanOrEqual(288);
    expect(containersOverlap(DIRECTION_CONTAINER_BOUNDS, MAIN_CONTAINER_BOUNDS)).toBe(false);
  });
});
