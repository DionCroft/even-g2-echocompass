# Visual System

EchoCompass uses a local procedural image above a separate text fallback. No downloaded or third-party artwork is bundled.

## Layout And Rendering

- G2 coordinate space: `576 x 288`.
- Image container: ID `2`, `direction-view`, `240 x 120` at `(168, 0)`.
- Text container: ID `1`, `main`, `488 x 164` at `(44, 124)` with event capture.
- Logical art grid: `24 x 12`, scaled by 10 to the image size.
- Palette: black plus bright, medium, and dim luminance levels that remain distinct in greyscale.
- Shapes are thick and directional; color is never the only cue.
- The image is a wearer-relative front arc, not a compass. Its five visible sectors are `FL`, `L`, `C`, `R`, and `FR`; `C` is the direction ahead at the centre of the current scan.

Canvas rendering disables smoothing. Each descriptor generates deterministic logical drawing operations. A scene signature includes the scene, coarse progress buckets, nine binned levels, result direction, confidence, and level bucket. Generated PNG frames are cached by signature.

## Transport

The startup page creates an empty image placeholder. The first raw PNG update is eligible only after the startup page succeeds. The image queue:

- serializes SDK `updateImageRawData` calls;
- keeps only the newest pending obsolete frame;
- deduplicates in-flight, pending, and last-successful signatures;
- enforces a 500 ms minimum interval, approximately 2 Hz;
- disables visuals after repeated failures; and
- clears pending work during shutdown.

Text uses an independent queue at approximately 4 Hz. It always includes complete guidance or the result, so an unsupported image container, failed image update, missing canvas, or disabled visual path never makes the app unusable.

The G2 text and image now share one relative acoustic-radar grammar:

```text
              AHEAD
       FL   L   C   R   FR
        .   .   *   .   .
LEFT  [---====#==---]  RIGHT

Strongest: Slight right
Confidence: Medium
```

- The dot or bright wedge marks the strongest accepted scan sector.
- The fixed-width `#` meter is anchored to the strongest sector. Its neighboring `=` halo is broader when confidence is lower, so uncertainty is visible without implying an exact bearing.
- During Ready and active scan phases, the centre target pulses at a bounded cadence as analysed audio level rises. That pulse means “sound is being heard”; it must never be interpreted as a source direction.
- `No clear direction` intentionally shows a diffuse/unknown radar rather than a highlighted wedge.

Both renderers use existing analysed audio and the existing scan estimator. They do not add new signal evidence, change the estimator, or claim calibrated SPL, a compass heading, distance, elevation, or microphone-array direction of arrival.

In browser development, the `Exact G2 text` panel shows this same payload in a 2:1 green-on-black preview. It reacts only after the simulated microphone or browser microphone is started. The production G2 path starts its microphone during normal startup.

Rapid animation is deliberately avoided because BLE/display churn, flicker, and power cost matter more than decorative motion. The radar uses at most two image frames per second and only animates live scenes when meaningful audio is present. Frame changes are otherwise event-driven or use coarse state buckets.
