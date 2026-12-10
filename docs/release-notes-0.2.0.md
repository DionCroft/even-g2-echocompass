# EchoCompass 0.2.0 Release Notes

## Status

Software-verified release candidate. Physical G2 validation is not complete and must follow `g2-hardware-test-plan.md`.

## Highlights

- Replaced loosely coupled view flags with an explicit phase state machine.
- Added 1.5-second left-facing preparation before the five-second sweep.
- Added nine internal sweep bins and robust No clear direction handling.
- Replaced repeated direct spectral work with a cached radix-2 FFT pipeline.
- Added 2048-sample Hann-window analysis, DC removal, profile energy, clipping, and approximately 4 Hz spectrum throttling.
- Added robust 1.5-second ambient noise calibration, slow adaptation, and frozen scan baselines.
- Added All, Hum, Mid, and Beep filters plus functional Low/Normal/High gates.
- Removed the invalid automatic raw-IMU direction assumption.
- Added raw motion diagnostics and optional strict calibrated-axis assistance.
- Added suspend/resume/exit coordination and idempotent device startup.
- Converted the companion page to a persistent DOM shell with targeted updates.
- Expanded simulator controls and hardware diagnostics behind a development gate.
- Added release-integrity checks for version, manifest, permission, assets, SDK pin, and production privacy boundaries.

## Compatibility

- App version: `0.2.0`
- Package ID: `com.dionmiroy.echocompass`
- Even Hub SDK: exactly `0.0.11`
- Manifest permission: `g2-microphone` only
- Expected package: `release/echocompass-0.2.0.ehpk`

## Privacy

All processing is local. Audio is not stored or uploaded. No network, backend, account, API key, or subscription is used.

## Upgrade Notes

Saved profile and sensitivity remain local. Any old or malformed calibration is rejected safely. Timed sweep requires no setup and remains the default method.
