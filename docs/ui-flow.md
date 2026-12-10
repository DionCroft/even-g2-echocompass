# UI Flow

## Startup

`Booting -> Starting microphone -> Calibrating room -> Ready`

Every phase renders meaningful text. Microphone denial shows `Microphone unavailable` with permission guidance. IMU failure does not block Ready because timed sweep remains available.

While audio is active, the Ready radar shows a small centre-origin pulse that reacts to coarse level above the calibrated room floor. It is deliberately symmetric and therefore makes no direction claim. Scan guidance and controls remain readable.

## Guided Scan

1. Single press from Ready, Result, or No clear direction enters `orienting-left`.
2. EchoCompass collects a short still baseline, then asks the wearer to turn left.
3. Sustained movement changes the text and image to `MOVEMENT DETECTED`.
4. Sufficient smooth displacement shows `LEFT POSITION READY`; scanning does not start yet.
5. After a short acknowledgement, `holding-left` requires about 550 ms of relative stillness.
6. Moving away during the hold returns to `orienting-left`.
7. A successful hold starts `scanning`; correct rightward reversal is acknowledged and continued leftward movement shows a wrong-way correction.
8. Single press while orienting forces timed fallback; while holding it cancels; while scanning it finishes early.
9. After about four seconds without useful movement, the screen explicitly offers timed fallback.
10. The final phase is Result or No clear direction, always expressed in text and image.

## Inputs

- Single press: guided scan, force timed fallback, cancel hold, or finish scan according to phase.
- Swipe up: next sound profile (`All`, `Hum`, `Mid`, `Beep`).
- Swipe down: next sensitivity (`Low`, `Normal`, `High`).
- Double press: system exit through `shutDownPageContainer(1)`.

## Result

The image and text show the same wearer-relative acoustic radar: `LEFT`, `AHEAD`, `RIGHT`, and the five sectors `FL`, `L`, `C`, `R`, `FR`. A bright wedge identifies the loudest accepted sector; its fixed-width halo visualizes low, medium, or high confidence. The text reports the approximate direction and confidence so the result remains usable if images fail. It never shows an exact compass bearing, a cardinal direction, or a source behind the wearer.

## Suspend And Resume

Suspension cancels an active scan and stops microphone/IMU sources. Resume shows `Resuming...`, rebuilds the bridge/services safely, recalibrates room noise, and returns to Ready instead of continuing a half-finished scan.
