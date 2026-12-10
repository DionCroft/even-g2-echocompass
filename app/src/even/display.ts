import type { EchoCompassState } from "../compass/compass-state";
import {
  formatRelativeDirection,
  radarSectorForBin,
  radarSectorForDirection,
  renderLiveRadarMeter,
  renderRelativeRadarDots,
  renderRelativeRadarLabels,
  renderRelativeRadarMeter
} from "../compass/relative-radar";

export const MAX_G2_LINES = 6;
export const MAX_G2_LINE_LENGTH = 38;
export const SOUND_METER_SEGMENTS = 10;

type SignalActivity = "IDLE" | "QUIET" | "HEARD" | "STRONG" | "LOUD" | "CLIP";

export function renderDisplayText(lines: readonly string[]): string {
  return lines
    // Leading spaces deliberately align the compact relative radar. The G2
    // renderer keeps spaces, so only trailing whitespace is removed.
    .map((line) => line.trimEnd().slice(0, MAX_G2_LINE_LENGTH))
    .filter(Boolean)
    .slice(0, MAX_G2_LINES)
    .join("\n");
}

/** Fixed-width ASCII meter: safe for the G2 font and stable as the level changes. */
export function renderSoundMeter(
  state: Pick<EchoCompassState, "listening" | "live">
): string {
  const level = Math.round(clamp(state.live.relativeLevelPercent, 0, 100));
  const filled = Math.round((level / 100) * SOUND_METER_SEGMENTS);
  const bar = `${"#".repeat(filled)}${"-".repeat(SOUND_METER_SEGMENTS - filled)}`;
  return `SND [${bar}] ${level}% ${signalActivity(state)}`;
}

export function renderProgressMeter(label: string, progress: number): string {
  const percent = Math.round(clamp(progress, 0, 1) * 100);
  const filled = Math.round((percent / 100) * SOUND_METER_SEGMENTS);
  return `${label} [${"#".repeat(filled)}${"-".repeat(SOUND_METER_SEGMENTS - filled)}] ${percent}%`;
}

export function renderCompassDisplay(state: EchoCompassState): string {
  switch (state.phase) {
    case "booting":
    case "starting-microphone":
      return renderDisplayText([
        "EchoCompass",
        "Starting microphone...",
        "Tap: guided scan",
        "Up: profile",
        "Down: sensitivity",
        "Double: exit"
      ]);
    case "calibrating-noise":
      return renderDisplayText([
        "EchoCompass | CALIBRATING",
        "Measuring room sound",
        renderSoundMeter(state),
        "Please stay still",
        `IMU: ${state.imuStatus === "Available" ? "ready" : "checking"}`,
        "Double: exit"
      ]);
    case "ready": {
      const readyDetails = state.temporaryNotice
        ? [state.temporaryNotice, renderSoundMeter(state), `Profile: ${state.profile} | Sens: ${state.sensitivity}`]
        : [
            ...renderRelativeRadarMap(
              2,
              renderLiveRadarMeter(state.live.relativeLevelPercent),
              markerForLiveState(state)
            ),
            `${signalActivity(state)}: live sound | Tap scan`,
            "Double: exit"
          ];
      if (state.temporaryNotice) {
        return renderDisplayText([
          "EchoCompass | READY",
          ...readyDetails,
          "Tap for guided scan",
          "Approximate only | Double: exit"
        ]);
      }
      return renderDisplayText([
        ...readyDetails,
      ]);
    }
    case "orienting-left": {
      const handshake = state.handshake;
      const guidance = handshake?.timedFallbackAvailable
        ? "No movement - turn farther LEFT"
        : handshake?.movementDetected
          ? "MOVEMENT DETECTED"
          : handshake?.baselineReady
            ? "TURN LEFT"
            : "Hold briefly, then TURN LEFT";
      return renderDisplayText([
        "EchoCompass | START POSITION",
        guidance,
        renderProgressMeter("LEFT", state.visual.orientationProgress),
        renderSoundMeter(state),
        "Tap: timed scan",
        "Double: exit"
      ]);
    }
    case "left-reached":
      return renderDisplayText([
        "EchoCompass | LEFT READY",
        "LEFT POSITION READY",
        renderSoundMeter(state),
        "Stay there - hold begins now",
        "Scan starts automatically",
        "Double: exit"
      ]);
    case "holding-left":
      return renderDisplayText([
        "EchoCompass | HOLD LEFT",
        "HOLD... stay still",
        renderProgressMeter("HOLD", state.visual.holdProgress),
        renderSoundMeter(state),
        "Scan starts automatically",
        "Tap: cancel | Double: exit"
      ]);
    case "scanning": {
      return renderDisplayText([
        ...renderRelativeRadarMap(
          radarSectorForBin(state.visual.currentBinIndex),
          renderLiveRadarMeter(state.live.relativeLevelPercent),
          "*"
        ),
        renderScanMotionLine(state),
        renderScanSoundLine(state)
      ]);
    }
    case "result": {
      const result = state.lastScanResult;
      return renderDisplayText([
        ...renderRelativeRadarMap(
          radarSectorForDirection(result?.direction),
          renderRelativeRadarMeter(
            radarSectorForDirection(result?.direction),
            result?.confidence ?? "Low",
            state.live.relativeLevelPercent
          ),
          "*"
        ),
        `Strongest: ${formatRelativeDirection(result?.direction)}`,
        `Confidence: ${result?.confidence ?? "Low"}`
      ]);
    }
    case "no-clear-direction":
      return renderDisplayText([
        ...renderRelativeRadarMap(null, renderRelativeRadarMeter(null), "?"),
        "NO CLEAR DIRECTION",
        state.lastScanResult?.reason ?? "Try a steadier scan"
      ]);
    case "microphone-unavailable":
      return renderDisplayText([
        "EchoCompass",
        "Microphone unavailable",
        "Check permission",
        "Relaunch the app",
        "Double: exit"
      ]);
    case "suspended":
      return renderDisplayText(["EchoCompass", "Suspended", "Scan cancelled", "Double: exit"]);
    case "resuming":
      return renderDisplayText(["EchoCompass", "Resuming...", "Restarting mic and IMU", "Double: exit"]);
    case "exit-requested":
      return renderDisplayText(["EchoCompass", "Exit requested", "Use system confirmation"]);
    case "error":
      return renderDisplayText(["EchoCompass", "Error", state.statusMessage, "Double: exit"]);
  }
}

function renderRelativeRadarMap(
  activeSector: 0 | 1 | 2 | 3 | 4 | null,
  meter: string,
  marker: string
): readonly string[] {
  return [
    "      AHEAD",
    renderRelativeRadarLabels(),
    `       ${renderRelativeRadarDots(activeSector, marker)}`,
    `LEFT ${meter} RIGHT`
  ];
}

function markerForLiveState(state: Pick<EchoCompassState, "live">): string {
  return state.live.relativeLevelPercent >= 8 ? "o" : ".";
}

function renderScanMotionLine(state: EchoCompassState): string {
  const guidance = state.visual.wrongWayDetected ? "!" : ">";
  if (state.scan.method === "timed-sweep") {
    return `TIMED ${guidance} | Double: exit`;
  }

  const evidence = state.scan.evidence;
  if (evidence.axis && evidence.lastImuPosition !== null) {
    return `IMU ${evidence.axis.toUpperCase()} ${formatRawValue(evidence.lastImuPosition)} d${formatRawValue(evidence.imuDelta)} ${guidance} | Double: exit`;
  }
  return `IMU waiting ${guidance} | Double: exit`;
}

function renderScanSoundLine(state: EchoCompassState): string {
  const evidence = state.scan.evidence;
  const aboveFloor = evidence.signalAboveFloorDb ?? state.live.signalAboveFloorDb;
  const trend = evidence.soundTrend === "rising"
    ? "UP"
    : evidence.soundTrend === "falling"
      ? "DN"
      : evidence.soundTrend === "steady"
        ? "="
        : "WAIT";
  return `SND ${formatDb(aboveFloor)} d${formatDb(evidence.signalDeltaDb)} ${trend}`;
}

function formatRawValue(value: number | null): string {
  if (!Number.isFinite(value)) return "--";
  const number = value as number;
  const magnitude = Math.abs(number);
  const rendered = magnitude >= 10
    ? magnitude.toFixed(1)
    : magnitude >= 1
      ? magnitude.toFixed(2)
      : magnitude.toFixed(3);
  return `${number >= 0 ? "+" : "-"}${rendered}`;
}

function formatDb(value: number | null): string {
  if (!Number.isFinite(value)) return "--";
  const number = value as number;
  return `${number >= 0 ? "+" : ""}${number.toFixed(1)}dB`;
}

function signalActivity(state: Pick<EchoCompassState, "listening" | "live">): SignalActivity {
  if (!state.listening) return "IDLE";
  if (state.live.clipped) return "CLIP";
  if (state.live.relativeLevelPercent < 8 || state.live.signalAboveFloorDb < 3) return "QUIET";
  if (state.live.relativeLevelPercent < 35) return "HEARD";
  if (state.live.relativeLevelPercent < 70) return "STRONG";
  return "LOUD";
}

function clamp(value: number, minimum: number, maximum: number): number {
  if (!Number.isFinite(value)) return minimum;
  return Math.min(maximum, Math.max(minimum, value));
}
