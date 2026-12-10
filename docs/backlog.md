# Backlog

## 0.3.3 Release Candidate

- Official G2 microphone, display, input, IMU, and exit paths.
- Defensive mono PCM processing and efficient FFT pipeline.
- Ambient noise calibration and sensitivity-aware gating.
- All, Hum, Mid, and Beep sound profiles.
- Guided per-scan movement handshake with timed fallback and nine internal bins.
- Non-overlapping image and text containers with procedural 240 x 120 direction scenes.
- Cached, deduplicated, serialized image transport with text-only failure fallback.
- Robust approximate result or No clear direction.
- Raw IMU motion diagnostics and strict optional calibrated-axis assistance.
- Suspend/resume/exit cleanup and local preference validation.
- Stable companion UI with gated development tools.
- Release-integrity checks and private-package workflow.

## Hardware Validation

- Complete the test matrix in `g2-hardware-test-plan.md`.
- Create `hardware-results.md` from the template only after collecting real measurements.
- Tune gates only from recorded G2 results, not browser impressions.
- Verify five-minute locked-phone resume and ten-minute microphone stability.
- Verify movement acknowledgement, left threshold, hold stability, reversal, and wrong-way correction across wearers.
- Verify image acceptance, update cadence, pending-exit cleanup, and text responsiveness on physical G2.

## Later, Evidence-Driven

- Adjust scan duration or confidence thresholds from hardware evidence.
- Add an intermittent-beep scan mode if timing tests justify it.
- Add profile-specific result tuning if recorded tests show a repeatable benefit.
- Add optional R1 controls if the SDK/event payload is verified.
- Revisit calibrated-axis assistance only if repeatability survives different fit and relaunch conditions.
- Tune temporary handshake thresholds only from recorded hardware evidence.
- Add new scenes only when they improve glance comprehension without increasing transport churn.

## Research Questions

- How does G2 automatic gain affect relative sweep comparisons?
- Which room types produce the most false peaks?
- What source distance remains useful for each profile?
- Does an accepted raw-axis calibration remain valid after removing and replacing the glasses?
