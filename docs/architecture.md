# Architecture

```text
G2 mono PCM / browser dev mic / simulated mic
    -> defensive PCM decoder
    -> rolling 8192-sample buffer
    -> per-chunk loudness analysis
    -> throttled 2048-sample FFT analysis
    -> profile energy + noise-floor gate
    -> scan session and nine sweep bins
    -> robust direction estimator
    -> EchoCompass phase state + immutable sweep visual state
    -> compact G2 text + companion UI

Raw G2 IMU x/y/z
    -> validation
    -> 300-500 ms per-scan baseline
    -> temporary dominant raw axis + instructed-left polarity
    -> movement acknowledgement -> left threshold -> still hold
    -> optional relative scan progress or timed fallback

Visual state
    -> deterministic 24 x 12 logical pixel scene
    -> cached 240 x 120 PNG bytes
    -> serialized/deduplicated image queue (2 Hz max)
    -> SDK image container ID 2

Text state
    -> concise complete fallback (4 Hz max)
    -> SDK event-capturing text container ID 1

Page lifecycle
    -> suspend: cancel scan and stop sources
    -> resume: show status and reinitialise sources
    -> exit: stop sources and request system shutdown
```

## Ownership

- `src/audio`: PCM, ring buffer, loudness, FFT/spectrum, profiles, noise floor, throttling, and development sources.
- `src/compass`: guided state machine, scan session, robust direction result, sweep visual state, and arrow meter.
- `src/imu`: raw sample parsing, temporary sweep handshake, motion analysis, and optional staged calibration.
- `src/visual`: procedural scene selection, logical pixel operations, caching, signatures, and update policy.
- `src/even`: official two-container bridge setup, text/image transport, microphone/IMU events, and input mapping.
- `src/lifecycle`: Android WebView visibility/page lifecycle coordination.
- `src/state`: small validated local preferences only.
- `src/ui`: stable companion DOM shell and targeted value updates.

## Resource And Privacy Boundary

All analysis runs inside the plugin/WebView session. There is no backend or network path. Raw audio and raw IMU sessions are not persisted.
