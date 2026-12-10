# Lifecycle

EchoCompass coordinates `visibilitychange`, `pageshow`, `pagehide`, and `beforeunload` because the Android WebView may suspend or restore the page independently of the G2 display.

## Startup

1. Render a non-blank boot state.
2. Wait for the official bridge.
3. Create an empty image container and a separate event-capturing text container.
4. After startup is accepted, allow the first queued procedural image update.
5. Start G2 microphone and IMU services.
6. Calibrate room noise and enter Ready.

Microphone and IMU starts are idempotent. Operation versions prevent a late async startup from resurrecting a source after stop. Event subscriptions and timers are not duplicated.

## Suspend

- Set a visible Suspended phase.
- Cancel guided orientation, hold, or scanning and discard the temporary handshake and partial scan.
- Stop simulated/browser sources, G2 microphone, and IMU.
- Preserve only validated preferences/calibration already written locally.

## Resume

- Show `Resuming...` immediately.
- Coalesce duplicate resume events into one operation.
- Reinitialise the bridge and restart available sources.
- Recalibrate ambient room noise.
- Return to Ready after successful reinitialisation.
- Never resume a half-completed scan.

## Exit

Double press enters Exit requested, stops all audio and IMU sources, clears app timers, pending text, pending images, and input/lifecycle listeners, then requests `shutDownPageContainer(1)`. A pending image write is allowed to finish harmlessly but cannot schedule a stale successor.

## Persistence

Only selected profile, sensitivity, a valid calibrated-axis record, and the optional onboarding flag are stored. Raw PCM, raw IMU sessions, scan histories, and source data are never persisted.
