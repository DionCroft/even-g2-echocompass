# G2 Hardware Test Plan

This matrix must be performed by the user with physical G2 glasses. Launch success is not hardware validation. Create `hardware-results.md` from `hardware-results-template.md` only after recording actual observations.

## Safety And Setup

- Use a second phone, laptop, or small speaker at a safe listening level.
- Begin in a quiet room with a fixed source and marked wearer position.
- Do not use dangerously loud tones or place a loud source close to the ear.
- Keep source level constant within each comparison set.
- Face the same initial direction and use a slow, repeatable left-to-right sweep.

## Sources

- 200 Hz steady hum.
- 1000 Hz steady tone.
- 3000 Hz intermittent beep.
- Ordinary fan or motor.
- Spoken sound.
- Broad, approximately uniform room noise.

## Matrix

Test each appropriate source across:

- Positions: far left, left, centre, right, far right.
- Distances: approximately 1 m, 2 m, and 4 m where practical.
- Profiles: All, Hum, Mid, Beep.
- Rooms/conditions: quiet room, ordinary furnished room, reflective room or corridor, mild background noise, moving source, and intermittent source.

Use the matching profile for primary accuracy scoring, then use mismatched profiles to verify that filtering changes the evidence sensibly. Run at least 10 scans for every scored position.

## Record Per Scan

- Source, position, distance, room, profile, and sensitivity.
- Reported direction.
- Confidence.
- Quality.
- Method (`timed-sweep`, `temporary-axis`, or `calibrated-axis`).
- Failure reason, if any.
- Raw scan axis, raw position delta, sweep-progress delta, sound-above-floor delta, and whether the observation was movement-linked or rejected.
- Whether the result was correct or adjacent and therefore acceptably close.
- Notes about reflections, clipping, source movement, and sweep quality.

## Initial Targets

- Coarse left/centre/right result is correct or adjacent in at least 8 of 10 quiet-room scans.
- The visible radar sector (`FL`, `L`, `C`, `R`, `FR`) agrees with the reported text direction for every accepted result.
- Uniform sound produces no false high-confidence direction.
- Weak or ambiguous sources produce `No clear direction` rather than false precision.
- Microphone remains stable for at least 10 continuous minutes.
- Display remains readable, responsive, and free of distracting flicker.
- Single press starts guidance, forces timed fallback, cancels hold, or finishes the correct scan phase.
- Swipe up changes profile.
- Swipe down changes sensitivity.
- Double press opens the Even system exit dialog.
- Microphone and IMU stop after confirmed exit.

## Lifecycle Run

1. Launch a packaged private build and reach Ready.
2. Begin and cancel guided orientation/hold; verify no stale result or temporary axis.
3. Begin a scan, suspend/lock during it, wait five minutes, and return.
4. Verify Resuming and room recalibration, then Ready rather than a resumed partial scan.
5. Complete a fresh scan.
6. Exit by double press and confirm shutdown.
7. Launch Conversate or Navigate and verify normal operation.
8. Relaunch EchoCompass and verify saved profile/sensitivity restore without a black screen.

## Guided Movement

- Tap while facing a comfortable centre position.
- Turn left slowly and confirm `MOVEMENT DETECTED` appears promptly after real motion.
- Confirm tiny motion does not produce a false acknowledgement.
- Continue left and confirm `LEFT POSITION READY` before scanning begins.
- Hold still and confirm the hold indication completes before the sweep.
- Sweep right and confirm the marker moves left to right.
- Continue left intentionally and confirm `TURN THE OTHER WAY`.
- Reverse correctly and confirm right-sweep acknowledgement clears the correction.
- Keep still for at least four seconds and confirm timed fallback is offered.
- Disable or reset the IMU path and confirm a complete timed scan remains possible.
- Hold the head still while changing the test tone level and confirm the observation is shown as a stationary sound change rather than strengthening a scan sector.
- Move smoothly with a steady test tone and confirm raw delta/progress change, movement-linked sample count, and sound trend update plausibly.

## Visual Results

Exercise far left, left, slight left, centre, slight right, right, far right, and no clear direction. For directional results, record low, medium, and high confidence examples and confirm the radar wedge, winning sector, confidence halo, and text all agree. Confirm no-clear uses a diffuse unknown radar without a highlighted wedge.

## Relative Radar Checks

- Confirm `AHEAD` appears at the top of the image and denotes the middle of the current scan, not geographic north.
- Confirm the Ready pulse reacts to an audible test tone but stays centred rather than pretending to identify its direction.
- Confirm the result wedge moves across the front arc as source position changes from left to right.
- Confirm an ambiguous or uniform sound remains diffuse and does not create an artificial centre wedge.
- Confirm no visual or text wording suggests cardinal direction, distance, elevation, or a source behind the wearer.

## Image Transport

- Confirm startup text appears before the first image and there is no blank screen.
- Confirm text remains responsive while images update.
- Watch for flicker, stale scenes, or concurrent-image errors during rapid phase changes.
- Confirm result imagery arrives promptly without exceeding a comfortable cadence.
- Trigger an image failure if the test environment permits and confirm complete text-only operation.
- Exit while an image is pending and confirm clean shutdown.
- Suspend/resume and confirm a meaningful scene returns without reviving a partial scan.

## Optional IMU Calibration Run

Timed sweep is the baseline. Only after completing baseline tests should the local calibration tool be tried. Record acceptance/rejection, candidate raw axis, quality score, fit changes, remove/replace repeatability, and whether calibrated-axis results improve the matrix. Rejection is a safe outcome.

Use the [direction-tag comparison](audio-direction-evaluation.md) to pair Hardware Lab microphone reports with the existing sweep results.
