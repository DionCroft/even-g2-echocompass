# EchoCompass Hardware Results Template

Copy this file to `hardware-results.md` only when physical G2 testing begins. Do not prefill measured fields or mark validation complete from simulator results.

## Build Under Test

- Version:
- Package SHA-256:
- Even app version:
- G2 firmware:
- Phone model / OS:
- Date:
- Tester:

## Environment

- Room description:
- Approximate dimensions:
- Furnishings/reflections:
- Background noise:
- Source device and volume setting:
- Glasses fit notes:

## Accuracy Runs

| Run | Source | Profile | Sensitivity | Position | Distance | Reported | Confidence | Quality | Method | Failure reason | Acceptably close | Notes |
| ---: | --- | --- | --- | --- | --- | --- | ---: | ---: | --- | --- | --- | --- |
| 1 | | | | | | | | | | | | |

Repeat at least 10 times for every scored position. Add rows as required.

## Aggregate Results

| Source / condition | Position | Correct or adjacent / 10 | No-clear count | False high-confidence count | Target met | Notes |
| --- | --- | ---: | ---: | ---: | --- | --- |
| | | | | | | |

## Stability And Controls

| Check | Pass / Fail | Evidence / observation |
| --- | --- | --- |
| 10-minute microphone stability | | |
| Display responsiveness/readability | | |
| Direction image appears above text | | |
| Direction image remains stable at <= 2 Hz | | |
| Text remains usable if image updates fail | | |
| Movement acknowledgement appears | | |
| Left endpoint and hold are recognised | | |
| Wrong-way sweep guidance appears | | |
| No-motion prompt allows timed fallback | | |
| Single press phase action | | |
| Swipe up profile | | |
| Swipe down sensitivity | | |
| Double press system exit | | |
| Microphone and IMU stop after exit | | |
| Five-minute locked-phone resume | | |
| Relaunch after exit | | |

## IMU Calibration Comparison

- Temporary per-scan candidate raw axis:
- Temporary axis quality:
- Assumed instructed-left polarity:
- Movement acknowledgement delay:
- Left reach repeatability:
- Hold completion repeatability:
- Right-reversal recognition:
- Calibration accepted/rejected:
- Candidate raw axis:
- Quality score:
- Timed-sweep aggregate:
- Calibrated-axis aggregate:
- Remove/replace repeatability:
- Keep calibration enabled? Why?

## Decision

- Hardware validation status:
- Blocking defects:
- Threshold changes supported by evidence:
- Follow-up build required:
