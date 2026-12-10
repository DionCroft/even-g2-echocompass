# Risks And Limitations

- The app receives a single mono stream, so true microphone-array direction-of-arrival is unavailable.
- Results describe the loudest point during a timed sweep, not an exact bearing.
- `LEFT`, `AHEAD`, and `RIGHT` are wearer-relative scan labels, not north/east/south/west. The radar cannot identify source distance, height, or whether a source is behind the wearer.
- Relative level and dBFS are not calibrated dB SPL.
- Reflections and echoes may make a surface appear louder than the original source.
- Moving sources reduce the validity of a left-to-right sweep.
- Intermittent sources can be missed or overrepresented depending on timing.
- Uniform sound should produce `No clear direction`, but real rooms are rarely acoustically uniform.
- Noisy environments reduce signal separation and confidence.
- A fast, jerky, incomplete, or uneven sweep reduces result quality.
- Low, Normal, and High sensitivity trade missed quiet sounds against uncertain detections.
- A clipped signal can corrupt relative comparisons and lowers scan quality.
- Raw IMU values have no assumed physical units or semantic axis.
- Raw IMU position/delta and sound-delta values in scan diagnostics are useful for evaluating a sweep, but are not degrees, calibrated distance, source level, or true direction of arrival.
- A moving or intermittent source can change level without head movement; EchoCompass deliberately rejects that observation as directional evidence, so a valid scan may produce `No clear direction` instead of a misleading answer.
- The temporary per-scan handshake assumes the first sustained smooth movement follows the instruction to turn left. Starting in the wrong direction can invert that scan's guidance.
- IMU thresholds are provisional until physical testing covers different wearers, fit, movement range, and firmware.
- A failed or unsupported image update removes visual assistance but does not change the text result or estimator.
- The live radar pulse is intentionally limited to about 2 Hz to reduce transport load and flicker. It signals heard sound only; it is not a real-time source-direction indicator.
- A locally accepted calibrated axis may still vary with fit, wearer, or firmware and must be validated on hardware.
- Browser and simulated microphone behavior cannot establish G2 microphone accuracy.
- The app is not for emergency, safety-critical, medical, hearing-assistance, security, or surveillance use.

EchoCompass stores no audio, uploads nothing, performs no network calls, and requires no account, API key, subscription, or backend.
