# EchoCompass 0.3.3 Release Notes

## Movement-Linked Scan Evidence

- Adds per-scan memory of the last usable raw IMU coordinate and sound observation.
- Displays the selected raw IMU axis, raw position delta, sound-above-floor delta, and sound trend while scanning.
- Accepts IMU-guided directional samples only after meaningful raw-coordinate or sweep-progress movement.
- Rejects duplicate same-position microphone observations so a stationary source cannot inflate one sector just because more audio callbacks arrive.
- Tracks substantial sound changes without corresponding head movement and conservatively rejects them as directional evidence.
- Keeps timed sweep unchanged as a usable no-IMU fallback.

## Accuracy And Safety

- Raw IMU values are explicitly diagnostic raw units, not angle, compass, distance, or true direction-of-arrival values.
- The result remains an approximate loudest point during a deliberate wearer-relative scan from a mono microphone stream.

## Package

- Version: `0.3.3`
- Package ID: `com.dionmiroy.echocompass`
- Permission: `g2-microphone` only
- Expected package: `release/echocompass-0.3.3.ehpk`
