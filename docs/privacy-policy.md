# Privacy Policy

## Data Use

EchoCompass uses the G2 microphone only while the app is running. Incoming mono PCM is analysed locally to calculate relative sound level, broad frequency information, selected-profile energy, and the loudest point during a deliberate head sweep.

- Audio is not stored.
- Audio is not logged.
- Audio is not transmitted or uploaded.
- No network request is made by the app.
- No API key, account, subscription, OAuth flow, or backend is required.

When available, raw G2 IMU values are used locally for motion-quality hints and a temporary per-scan movement handshake. The temporary axis and polarity are discarded after the scan. Raw IMU sessions are not uploaded or persisted. If the user deliberately runs the separate development calibration and it passes quality checks, only the resulting local axis parameters may be retained in local storage.

Direction graphics are generated locally from bounded scan state. They contain no captured image, audio, location, or personal content.

EchoCompass does not use location, phone microphone, camera, album, contacts, calendar, account, or advertising data. Its manifest permission is limited to `g2-microphone`.

Browser microphone mode is a development-only test tool and is not part of normal production G2 operation.
