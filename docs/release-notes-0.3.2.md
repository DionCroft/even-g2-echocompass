# EchoCompass 0.3.2 Release Notes

## Relative Acoustic Radar

- Replaced the direction-arrow presentation with an honest wearer-relative acoustic radar in both the G2 image and exact text payload.
- Uses `LEFT`, `AHEAD`, and `RIGHT` with the five visual sectors `FL`, `L`, `C`, `R`, and `FR`.
- Highlights the strongest scan sector with a fixed-width wedge meter and expresses confidence through the width of its local halo.
- Adds a bounded centre-origin pulse for live audio. It indicates that sound is being heard, not where the sound is located.
- Preserves `No clear direction` as an explicit diffuse state instead of inventing a direction.

## Accuracy And Safety

- The visual is tied only to the wearer’s deliberate scan, not a compass heading or absolute map.
- EchoCompass still uses one mono microphone stream, so it cannot identify cardinal direction, distance, elevation, behind-the-wearer sources, or true microphone-array direction of arrival.
- Existing robust scan gates, clipping checks, motion-quality checks, and ambiguity rejection continue to determine the final result and confidence.

## Package

- Version: `0.3.2`
- Package ID: `com.dionmiroy.echocompass`
- Permission: `g2-microphone` only
- Expected package: `release/echocompass-0.3.2.ehpk`
