# EchoCompass 0.3.0 Release Notes

## Guided Movement

- Replaced timer-only scan preparation with a per-scan IMU-aware left-turn handshake.
- Added real movement acknowledgement, left-position threshold, still hold, rightward reversal acknowledgement, and wrong-way correction.
- Added a four-second no-movement prompt and one-tap timed fallback.
- Kept optional deliberate calibration and all 0.2.0 estimator safeguards.

## G2 Visuals

- Added a non-overlapping `240 x 120` image container above the event-capturing text container.
- Added 13 deterministic procedural scenes for startup, guidance, scanning, outcomes, errors, and resume.
- Added nine live scan bins, provisional strongest-bin feedback, result arrows, confidence arcs, and diffuse no-clear imagery.
- Added cached, serialized, deduplicated image updates at no more than approximately 2 Hz.
- Added automatic text-only fallback after repeated visual failures.

## Companion And Verification

- Added the exact generated-image preview, movement/hold diagnostics, temporary raw-axis quality, and a nine-bin chart.
- Added a development-only Guided Sweep Lab with guidance, fallback, result, and no-clear scenarios.
- Expanded automated coverage for the handshake, layout, visual system, scan snapshots, image queue, and stable companion shell.

## Release Contract

- Version: `0.3.0`
- Package ID: `com.dionmiroy.echocompass`
- SDK/minimum SDK: `0.0.11`
- Permission: `g2-microphone` only
- Expected package: `release/echocompass-0.3.0.ehpk`

This is software-verified only. Image acceptance, IMU thresholds, update comfort, and direction performance still require the physical G2 test plan.
