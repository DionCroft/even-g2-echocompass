import { describe, expect, it } from "vitest";
import {
  radarBinForDirection,
  radarSectorForBin,
  radarSectorForDirection,
  renderLiveRadarMeter,
  renderRelativeRadarDots,
  renderRelativeRadarMeter
} from "../src/compass/relative-radar";

describe("relative acoustic radar", () => {
  it("collapses the nine internal scan bins into five wearer-relative sectors", () => {
    expect(Array.from({ length: 9 }, (_, index) => radarSectorForBin(index))).toEqual([
      0, 0, 1, 1, 2, 3, 3, 4, 4
    ]);
  });

  it("never invents a cardinal direction for a scan label", () => {
    expect(radarSectorForDirection("Far left")).toBe(0);
    expect(radarSectorForDirection("Centre")).toBe(2);
    expect(radarSectorForDirection("Far right")).toBe(4);
    expect(radarSectorForDirection("No clear direction")).toBeNull();
  });

  it("uses the same approximate bin mapping for the pixel radar", () => {
    expect(radarBinForDirection("Slight left")).toBe(3);
    expect(radarBinForDirection("Centre")).toBe(4);
    expect(radarBinForDirection("Slight right")).toBe(5);
  });

  it("draws a compact sector row and a fixed-width directional strip", () => {
    expect(renderRelativeRadarDots(3)).toBe(".   .   .   *   .");
    expect(renderRelativeRadarMeter(3, "Medium", 0)).toHaveLength(15);
    expect(renderRelativeRadarMeter(null)).toBe("[------?------]");
    expect(renderLiveRadarMeter(0)).toBe("[------o------]");
    expect(renderLiveRadarMeter(80)).toContain("===o===");
  });

  it("keeps the marker while making low-confidence uncertainty visibly wider", () => {
    const high = renderRelativeRadarMeter(2, "High", 0);
    const low = renderRelativeRadarMeter(2, "Low", 0);

    expect(high).toContain("#");
    expect(low).toContain("#");
    expect((low.match(/=/g) ?? []).length).toBeGreaterThan((high.match(/=/g) ?? []).length);
  });
});
