# Direction Algorithm

EchoCompass estimates where a selected sound was loudest during a deliberate scan. It does not estimate an acoustic bearing from multiple microphones.

## Sampling

The guided orientation and hold phases contribute no direction samples. The default scan lasts 5000 ms. With a usable per-scan handshake, relative rightward progress can assign samples to nine bins; otherwise timestamp progress provides the same safe timed sweep:

```text
far-left | left | slight-left | centre-left | centre | centre-right | slight-right | right | far-right
```

A temporary raw axis or an accepted local calibration may replace timestamp progress only when its quality is sufficient. Both are approximate sweep coordinates, never compass angles or physical bearings.

For an IMU-linked scan, the session remembers the previous usable raw coordinate, sweep progress, selected-profile sound-above-floor value, and relative level. It exposes the current raw delta and sound delta in the companion/G2 scan display. A new spectrum frame counts as directional evidence only after meaningful progress or raw-axis movement. Frames at effectively the same position are rejected, and substantial sound changes without movement are tracked as suspicious rather than assigned to a second directional sector. The raw coordinates are diagnostic sensor units, not degrees, metres, or compass headings.

The app groups the nine internal scan bins into five display sectors for the relative radar:

```text
FL  <- bins 0-1
L   <- bins 2-3
C   <- bin 4 (ahead at the scan centre)
R   <- bins 5-6
FR  <- bins 7-8
```

The grouping is visual only. Final text still uses the more precise seven direction labels below. `Ahead` means the middle of the wearer’s scan, never a north-facing, absolute, or geographic direction.

## Evidence Gates

A sample must be sufficiently above the frozen room baseline for the current sensitivity. Quiet/invalid samples are rejected. Each bin accumulates valid selected-profile evidence, clipping count, and coverage.

At completion, the estimator:

1. Smooths neighboring bin evidence to reduce a single boundary sample deciding the result.
2. Compares the winning region with the runner-up.
3. Checks valid sample count, signal above floor, scan completeness, bin coverage, clipping, motion quality, and movement-linked evidence for IMU scans.
4. Reduces confidence for early completion, clipping, repeated same-position observations, sound changes without movement, inconsistent movement, and weak separation.
5. Rejects isolated spikes and broadly uniform energy.

`ScanSession.getVisualSnapshot()` calculates provisional robust bin levels for the display. It requires repeated evidence before naming a provisional strongest bin. Reading this snapshot cannot alter samples, evidence gates, or the final estimator.

## Labels

The two centre-adjacent internal bins collapse into stable public labels. Output is one of:

- Far left
- Left
- Slight left
- Centre
- Slight right
- Right
- Far right
- No clear direction

`No clear direction` is a valid and preferred result when evidence is weak, uniform, incomplete, or ambiguous. A poor scan must not silently default to Centre.

## What The Radar Does Not Measure

The radar has no behind-the-wearer sector because a front arc is clearer and more honest for this guided left-to-right scan. With the currently available mono microphone stream and raw IMU values, EchoCompass cannot measure true direction of arrival, compass heading, cardinal direction, source distance, elevation, or a 360-degree acoustic map.

## Environmental Limits

Reflections can relocate the apparent loudest point. Moving or intermittent sources violate the simple sweep assumption. High background noise reduces contrast. Results therefore remain approximate even when confidence is high.
