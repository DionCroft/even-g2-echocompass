import type { ScanDirection } from "./compass-state";

export function directionToArrowMeter(direction: ScanDirection): string {
  switch (direction) {
    case "Far left":
      return "LEFT <<<<<";
    case "Left":
      return "LEFT <<<";
    case "Slight left":
      return "LEFT <";
    case "Centre":
      return "CENTRE |";
    case "Slight right":
      return "> RIGHT";
    case "Right":
      return ">>> RIGHT";
    case "Far right":
      return ">>>>> RIGHT";
    case "No clear direction":
      return "NO CLEAR DIRECTION";
  }
}
