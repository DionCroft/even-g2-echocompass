# Compare the SDK direction tag with an EchoCompass sweep

Use the [G2 Hardware Lab](https://github.com/DionCroft/even-g2-hardware-lab) Audio screen to export one JSON report for each stationary trial, then run EchoCompass against the same placement and note the sweep sector and confidence. Use known left, centre and right positions with matched source distance and volume. Use speech, a steady tone and an empty or diffuse-noise condition. Keep the same labelled conditions when repeating the test in another room. Keep the collected reports private unless everyone involved agrees to share them.

Use one set of trials to learn the mapping and an independent set to score it. Ideally use a different room for evaluation, and include all three positions and a no-direction control in that room. Pair each report with the sweep from the same condition. Use `unclear` and confidence `none` for EchoCompass's No clear direction.

Place the reports next to your `trials.json` or in a subfolder. The file format below shows one manifest row. Add the rest of the actual observations before using the comparison.

```json
{
  "version": 1,
  "trials": [
    {
      "report": "reports/room-a-left-speech-01.json",
      "split": "calibration",
      "room": "room-a",
      "stimulus": "speech",
      "truth": "left",
      "sweep": "unclear",
      "sweepConfidence": "none"
    }
  ]
}
```

Run from this repository with Node:

```text
node tools/evaluate-audio-direction.mjs trials.json
```

The report gives tag coverage, exact sector hits, missed and wrong directions, and confidently wrong directions for each room and stimulus. It compares the existing sweep, the tag alone, and a hypothetical rule that uses a strong tag result only when the sweep was unclear. The exploratory tag rule learns raw-value associations from calibration trials, requires 75% agreement and at least three frames for a decision, and abstains on missing or unlearned values. These criteria are for analysing results and carry no angle interpretation.

Review tag-only coverage and the hypothetical rule on independently collected speech and tone trials. Improvement requires more correct outcomes with no increase in confidently wrong outcomes, including the no-direction control. Raw values and fitted mappings may vary with room, fit and firmware. The experiment runs offline and the app's direction estimator remains on the existing sweep.
