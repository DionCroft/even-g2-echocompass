# EchoCompass Even Hub App

This directory contains the deployable EchoCompass `0.3.3` Vite/TypeScript app. It uses `@evenrealities/even_hub_sdk` `0.0.11` and requests only `g2-microphone`.

## Commands

```powershell
npm install
npm run dev:local
npm run test
npm run build
npm run check:release
npm run verify
npm run pack
```

- `npm run dev` listens on the LAN for simulator or QR testing.
- `npm run verify` runs tests, production build, and release-integrity checks.
- `npm run pack` writes `release/echocompass-0.3.3.ehpk` when the Even Hub CLI is installed.
- `npm run pack:check` also asks the CLI to run its package check.
- Both package commands pass `--no-ignore` so the ignored local `dist/` directory is included in the `.ehpk`.

## Production Behavior

The app creates an empty 240 x 120 image container and a separate event-capturing text container before starting microphone capture. The image and text both use a wearer-relative acoustic radar: left, ahead, and right only. Text is deduplicated at about four updates per second. Procedural images are cached, serialized, deduplicated, and limited to about two updates per second. Repeated image failures disable visuals while the complete text flow continues.

When IMU data is usable, each scan learns one temporary raw axis and instructed-left polarity, acknowledges movement, confirms the left position, requires a short still hold, and then tracks the rightward reversal. It records raw position and sound deltas only for the current scan, accepting directional samples only when the sweep has meaningfully moved. It never treats raw axes as an absolute angle or bearing. Timed sweep remains available without IMU or permanent calibration.

No server, network connection, account, API key, or external service is required.
