# IMU Calibration

## Default Behavior

The SDK exposes raw `x`, `y`, and `z` IMU values. EchoCompass does not call these values yaw, heading, degrees, or radians and does not infer their units or semantics.

Without calibration, raw changes provide only local motion diagnostics:

- still or moving
- smoothness
- continuity
- excessive jerk
- sample cadence
- movement-quality hints

Timed sweep remains fully functional when IMU is missing, invalid, or unsuitable.

## Temporary Guided Handshake

Normal 0.3.3 scans do not require the deliberate calibration below. Each scan can collect a 300-500 ms baseline, identify the dominant changing raw axis, and treat the first sustained instructed-left movement as a temporary polarity. It then requires meaningful displacement and a short still hold before the rightward scan. The mapping is discarded after that scan.

If no useful mapping emerges, motion is noisy, samples are invalid, or the wearer taps while orienting, EchoCompass uses timed sweep. This process does not establish an absolute orientation or exact angle.

## Optional Deliberate Calibration

The development calibration flow records:

1. Two seconds still at centre.
2. Five seconds sweeping left to right.
3. Five seconds sweeping right to left.

Every raw axis is evaluated. A candidate must have enough samples, strong progress correlation in opposite directions, low stationary noise relative to sweep range, good monotonicity, repeatable endpoints, and dominance over competing axes. Current acceptance gates include correlation at least 0.75, monotonicity at least 0.65, repeatability at least 0.55, range at least five times stationary noise, and axis dominance at least 1.15.

If any check fails, the result is `Calibration unsuitable - using timed sweep`. Rejection never blocks the app.

## Persistence

Only an accepted versioned calibration is eligible for local persistence: axis name, polarity, endpoint references, stationary noise, quality score, and creation time. Raw calibration samples are not persisted. Malformed saved data is ignored. Reset removes the saved calibration.

## Hardware Caution

Acceptance proves only that one raw axis behaved consistently during that local session. It does not prove a physical angle or permanent orientation. Fit, wearer, firmware, or replacing the glasses may change behavior. Compare calibrated-axis results against timed-sweep results before relying on assistance.
