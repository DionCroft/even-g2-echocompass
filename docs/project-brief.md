# Project Brief

## Product

EchoCompass helps a G2 wearer compare where a selected sound was loudest during a deliberate left-to-right head sweep. Suitable examples include a beeping device, a fan, a motor hum, an intermittent noise, and playful room-level comparisons.

## Experience

The app first calibrates ambient room noise. A single press begins a guided left-turn handshake. With usable IMU motion, EchoCompass acknowledges movement, confirms the left position, requires a short still hold, then starts the rightward sweep automatically. The result uses a coarse label, procedural direction graphic, and confidence/quality wording. Ambiguous evidence produces `No clear direction`.

## Product Boundaries

- One mono microphone stream is analysed locally.
- True microphone-array bearing and beamforming are not available.
- The result is the loudest point during a scan, not an exact acoustic bearing.
- Relative level is not calibrated SPL.
- A temporary per-scan raw-axis handshake can assist without permanent setup.
- Timed sweep remains the safe fallback when the handshake is unavailable or unsuitable.
- No audio storage, upload, network, account, subscription, API key, or backend exists.
- The app is not medical, security, surveillance, hearing-assistance, paranormal, emergency, or professional acoustic equipment.

## Release Status

Version `0.3.3` is a software-tested release candidate. Physical G2 image transport, movement thresholds, microphone stability, controls, resume behavior, display comfort, movement-linked audio/IMU evidence, and the wearer-relative acoustic radar still require the matrix in `g2-hardware-test-plan.md`.
