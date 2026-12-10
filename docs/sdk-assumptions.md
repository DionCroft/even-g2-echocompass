# SDK Assumptions

## Pinned Interface

- `@evenrealities/even_hub_sdk` is pinned exactly to `0.0.11`.
- Manifest edition is `202601`; minimum app version is `2.0.0`.
- The startup page is created before device microphone startup.
- Startup declares exactly two non-overlapping containers in the G2 `576 x 288` coordinate space.
- Image container ID `2`, `direction-view`, is `240 x 120` at `(168, 0)` and starts without image bytes.
- Text container ID `1`, `main`, is `488 x 164` at `(44, 124)` and is the only event-capture container.
- Updates use `textContainerUpgrade`, are deduplicated, and are throttled to about 4 Hz.
- Images use `updateImageRawData` only after startup succeeds; writes are serialized and throttled to about 2 Hz.
- Root double press requests `shutDownPageContainer(1)`.

## Audio

- Audio events expose one `Uint8Array`-compatible PCM stream.
- The stream is treated as 16 kHz, signed 16-bit little-endian, mono.
- Separate microphone channels are not assumed; true microphone-array bearing is unavailable.

## IMU

- IMU startup uses the SDK control path and raw `x`, `y`, and `z` values.
- The code does not assume units, angles, orientation, or a semantic axis.
- A guided scan may learn one temporary raw axis and instructed-left polarity from relative motion.
- The temporary mapping belongs to one scan and is never called yaw, heading, degrees, or radians.
- Calibrated-axis assistance requires a staged physical calibration that passes strict quality checks.
- IMU absence or invalid samples always fall back to timed sweep.

## To Verify On Hardware

- Actual microphone chunk cadence, gain, clipping behavior, and ten-minute stability.
- Raw IMU cadence and whether any axis can pass repeatable calibration on the wearer.
- Temple input payloads and root double-press exit behavior.
- Display line wrapping, readability, update comfort, and resume behavior after phone lock.
- Image-container acceptance, PNG update reliability, visual cadence, and text-only fallback.
- Per-wearer left threshold, hold stability, rightward reversal, and wrong-way correction behavior.
