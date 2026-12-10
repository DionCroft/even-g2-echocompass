# Audio Processing

## Input Contract

EchoCompass accepts one `Uint8Array`-compatible stream interpreted as 16 kHz signed 16-bit little-endian mono PCM. The decoder ignores an unmatched final byte, rejects empty data safely, and normalises samples to floating-point values.

## Pipeline

```text
PCM bytes
  -> signed sample decoding
  -> 8192-sample rolling buffer
  -> per-useful-chunk DC-aware loudness analysis
  -> 2048-sample spectral window at about 4 Hz
  -> profile energy and dominant frequency
  -> noise-floor-relative scan sample
```

Loudness analysis provides DC offset, RMS, peak, dBFS, and clip detection. Values are digital full-scale/relative values, never calibrated dB SPL.

## FFT Choice

The spectrum uses an iterative radix-2 Cooley-Tukey FFT with cached bit-reversal, twiddle, and Hann-window plans. Each analysis removes the mean before applying the window. A 2048-sample window at 16 kHz spans about 128 ms and has a raw bin spacing of 7.8125 Hz. This improves low-frequency discrimination over 1024 samples while remaining modest for a phone WebView.

Quadratic interpolation around the strongest bin refines the displayed dominant-frequency estimate. Profile energy sums spectral energy only inside the selected range.

## Processing Rates

- Useful incoming chunks update rolling loudness.
- Spectrum work is throttled to one run per 250 ms, approximately 4 Hz.
- G2 display updates are independently capped near 4 Hz and skipped when text is unchanged.
- G2 direction images use quantised scene states, are capped at 2 Hz, and retain only the newest pending frame.
- A render cycle does not automatically cause an FFT.

## Noise Floor

After microphone startup, approximately 1.5 seconds of per-profile samples are collected. A robust median establishes each baseline. If too little input arrives, a conservative fallback permits the app to continue.

Outside a scan, the baseline adapts very slowly only when observations remain near the current ambient level. During guided orientation, the hold, and the active sweep, the relevant baseline is frozen so the source cannot become its own background.

Sensitivity affects real gates:

| Mode | Minimum above floor | Winner advantage | Minimum valid samples |
| --- | ---: | ---: | ---: |
| Low | 12 dB | 5 dB | 12 |
| Normal | 8 dB | 4 dB | 8 |
| High | 5 dB | 3 dB | 6 |

These thresholds are initial software values and require G2 evidence before tuning.
