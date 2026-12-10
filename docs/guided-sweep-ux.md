# Guided Sweep UX

EchoCompass 0.3.3 acknowledges actual relative movement so the wearer knows when guidance is responding. It does not infer an absolute orientation, yaw, bearing, angle, or compass heading.

## Per-Scan Handshake

1. **Baseline:** after a Ready tap, collect about 400 ms of still raw `x`, `y`, and `z` samples and estimate each axis's local noise range.
2. **Movement detected:** select the axis with the strongest meaningful change. The first sustained smooth movement is assumed to follow the instruction to turn left. This polarity exists only for the current scan.
3. **Left reached:** convert signed displacement above the baseline into bounded progress. Tiny or jerky movement is not enough. At the threshold, show `LEFT POSITION READY` without starting the scan immediately.
4. **Hold:** acknowledge the position, then require about 550 ms of relative stillness. Significant drift returns to the left-turn instruction.
5. **Sweep right:** begin automatically after the hold. Movement opposite the temporary left polarity acknowledges the expected rightward reversal. Continued movement in the original direction shows `TURN THE OTHER WAY`.

## Movement-Linked Evidence

During the sweep, EchoCompass remembers the prior usable observation. The text and companion UI expose the selected raw IMU axis, its latest raw position, raw delta, sweep-progress delta, sound above the frozen room floor, sound delta, and trend. These are diagnostic relative values only; they are not physical coordinates or degrees.

For temporary-axis and calibrated-axis scans, a microphone spectrum update only becomes a new directional sample when the temporary sweep coordinate or raw position has moved meaningfully. A similar sound level at the same position is ignored as duplicate evidence. A substantial sound change without movement is recorded as a conservative warning and cannot make a sector appear stronger by itself. Timed sweeps remain unaffected because they have no reliable raw position coordinate.

## Fallback

No permanent setup is required. If IMU is missing, invalid, noisy, or cannot establish a useful axis, timed sweep remains complete and usable. After about four seconds without useful movement, the text offers a one-tap timed scan. The wearer can also force timed scan earlier by tapping while orienting.

The temporary raw axis improves progress feedback only when its quality is sufficient. It never changes the estimator's safety gates or claims an exact physical direction.
