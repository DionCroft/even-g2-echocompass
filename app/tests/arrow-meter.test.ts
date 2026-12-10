import { describe, expect, it } from "vitest";
import { directionToArrowMeter } from "../src/compass/arrow-meter";

describe("arrow meter", () => {
  it("renders progressively stronger left arrows", () => {
    expect(directionToArrowMeter("Slight left")).toBe("LEFT <");
    expect(directionToArrowMeter("Left")).toBe("LEFT <<<");
    expect(directionToArrowMeter("Far left")).toBe("LEFT <<<<<");
  });

  it("renders centre without space-dependent alignment", () => {
    expect(directionToArrowMeter("Centre")).toBe("CENTRE |");
  });

  it("renders progressively stronger right arrows", () => {
    expect(directionToArrowMeter("Slight right")).toBe("> RIGHT");
    expect(directionToArrowMeter("Right")).toBe(">>> RIGHT");
    expect(directionToArrowMeter("Far right")).toBe(">>>>> RIGHT");
  });

  it("uses an explicit ambiguous result", () => {
    expect(directionToArrowMeter("No clear direction")).toBe("NO CLEAR DIRECTION");
  });

  it("keeps every directional label compact", () => {
    const labels = [
      "Far left",
      "Left",
      "Slight left",
      "Centre",
      "Slight right",
      "Right",
      "Far right"
    ] as const;

    expect(labels.every((label) => directionToArrowMeter(label).length <= 12)).toBe(true);
  });
});
