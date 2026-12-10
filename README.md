# EchoCompass

EchoCompass `0.3.3` is an offline acoustic scanning utility for Even Realities G2. It guides the wearer to a left starting position, follows a deliberate rightward head sweep, and reports where the selected kind of sound was loudest.

The result is approximate. Even Hub currently supplies this app with one mono PCM stream, so EchoCompass is not microphone-array direction finding, beamforming, an exact bearing, calibrated sound-level equipment, or an emergency locator.

**Release status:** software-verified release candidate awaiting the documented physical G2 test matrix. A successful launch alone is not hardware validation.

## What 0.3.3 Includes

- Official Even Hub SDK `0.0.11` microphone, IMU, display, input, and exit integration.
- A two-container G2 interface: a 240 x 120 procedural relative acoustic radar above concise text.
- A five-sector wearer-relative map: `FL`, `L`, `C`, `R`, `FR`, with explicit `LEFT`, `AHEAD`, and `RIGHT` references.
- A fixed-width radar meter whose wedge marks the strongest scan sector and whose halo conveys confidence without making a false precision claim.
- A centre-origin live pulse that reacts to coarse sound level without claiming it is a source direction.
- Per-scan movement acknowledgement, left-position confirmation, hold confirmation, and right-sweep feedback.
- Per-scan IMU/audio observation memory: raw position delta, sweep-progress delta, sound-above-floor delta, and rising/steady/falling trend are retained for the current scan.
- Movement-linked evidence gating so repeated microphone frames at the same head position cannot overweight a sector; substantial sound changes without corresponding movement are treated conservatively.
- A temporary raw-axis handshake when usable IMU motion is available, with no permanent setup required.
- A safe five-second timed sweep when IMU guidance is unavailable, noisy, invalid, or explicitly skipped.
- Nine internal sweep bins and seven user-facing direction labels.
- `No clear direction` for weak, uniform, incomplete, clipped, or ambiguous scans.
- 16 kHz mono PCM decoding, DC removal, RMS, peak, dBFS, and clipping analysis.
- A cached 2048-sample Hann-window FFT at approximately 4 Hz.
- Ambient noise-floor calibration and slow idle adaptation.
- Sound profiles for All, Hum, Mid, and Beep energy.
- Low, Normal, and High sensitivity modes that change scan gates.
- Raw IMU motion-quality hints and temporary per-scan progress assistance.
- Optional calibrated-axis assistance only after strict local calibration.
- Browser companion UI, simulated inputs, and browser microphone development mode.
- Suspend, resume, and exit cleanup for microphone and IMU resources.

## Scan Workflow

1. Launch EchoCompass and remain still while room noise is calibrated for about 1.5 seconds.
2. Select a sound profile and sensitivity if needed.
3. Single press from Ready, Result, or No clear direction.
4. Turn left until `MOVEMENT DETECTED` and `LEFT POSITION READY` appear.
5. Hold briefly, then turn slowly and evenly to the right when the sweep begins.
6. EchoCompass reports the loudest point during that scan, or `No clear direction` when the evidence is insufficient.

If the IMU cannot establish useful relative motion after about four seconds, tap once to use the timed sweep. Orientation and hold samples are never included in the direction result. Finishing early lowers completeness and normally lowers confidence.

## Controls

- Single press: begin a guided scan; force timed fallback while orienting; cancel while holding; or finish an active scan early.
- Swipe up: cycle `All -> Hum -> Mid -> Beep`.
- Swipe down: cycle `Low -> Normal -> High` sensitivity.
- Double press: request the Even system exit flow.

## Sound Profiles

| Profile | Approximate range | Intended use |
| --- | ---: | --- |
| All | 80-7000 Hz | Broad ambient sound |
| Hum | 40-500 Hz | Fans, motors, and low hum |
| Mid | 300-2500 Hz | General room and speech-like sound |
| Beep | 1000-7000 Hz | Alarms and electronic beeps |

## Develop And Verify

```powershell
cd 02-echo-compass\app
npm install
npm run dev:local
```

For LAN and simulator access:

```powershell
npm run dev
```

Verify and package:

```powershell
npm run verify
npm run pack
```

The package path is `app/release/echocompass-0.3.3.ehpk`.

Development controls are shown by Vite development mode or an explicit `VITE_SHOW_DEV_TOOLS=true`. They default to hidden in production. Browser microphone mode is development-only and is never started automatically.

The `Exact G2 text` panel mirrors the string sent to the SDK text container. Start the simulated microphone or browser microphone in development to see the sound meter react. On G2 hardware, microphone capture starts as part of the normal app startup flow.

## Local-Only Privacy

- PCM is analysed locally during the current app session.
- Audio is not stored, logged, uploaded, or transmitted.
- Raw IMU sessions are not persisted or uploaded.
- A valid local calibration may persist as a few axis parameters.
- No network, API key, account, subscription, OAuth flow, or backend is used.
- The manifest requests only `g2-microphone`.

## Important Limits

- Relative level and dBFS are not calibrated dB SPL. The G2 scan values labelled `IMU` are raw sensor values and deltas, not degrees, metres, compass bearings, or a source distance.
- `AHEAD`, `LEFT`, and `RIGHT` are relative to the wearer’s scan, not compass headings. The app cannot identify north/east/south/west, source distance, elevation, or whether a source is behind the wearer.
- Reflections can make a wall or corridor appear louder than the original source.
- Moving and intermittent sources reduce scan consistency.
- Uniform room noise should produce `No clear direction`, not a precise answer.
- Noisy rooms and low signal-to-noise ratios reduce confidence.
- EchoCompass is not for medical, hearing-assistance, security, surveillance, emergency, or safety-critical use.

See [guided sweep UX](docs/guided-sweep-ux.md), [visual system](docs/visual-system.md), [deployment](docs/deployment.md), [hardware test plan](docs/g2-hardware-test-plan.md), and [0.3.3 release notes](docs/release-notes-0.3.3.md) before installing a private build.
