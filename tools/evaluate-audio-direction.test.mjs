import { strict as assert } from "node:assert";
import { test } from "node:test";
import { evaluate } from "./evaluate-audio-direction.mjs";

function trial(split, truth, tag, sweep = "unclear", room = split === "calibration" ? "A" : "B",
  sweepConfidence = sweep === "unclear" ? "none" : "high", count = 9) {
  return {
    split, truth, sweep, room, sweepConfidence, stimulus: "synthetic",
    audio: { frames: 10, tagged: tag === null ? 0 : count, tags: tag === null ? [] : [[tag, count]] }
  };
}

test("learns only from calibration, scores held-out data and counts a false rescue", () => {
  const result = evaluate([
    trial("calibration", "left", -3), trial("calibration", "centre", 0),
    trial("calibration", "right", 3), trial("evaluation", "left", -3),
    trial("evaluation", "right", 0, "right"), trial("evaluation", "none", 0),
    trial("evaluation", "centre", 99, "centre")
  ]);
  assert.equal(result.crossRoomHoldout, true);
  assert.deepEqual(result.tagMap, { "-3": "left", "0": "centre", "3": "right" });
  assert.equal(result.total.sweep.correct, 3);
  assert.equal(result.total.sweepWithHypotheticalRescue.correct, 3);
  assert.equal(result.total.sweepWithHypotheticalRescue.confidentlyWrong, 1);
  assert.equal(result.rows[3].tag, "unclear");
});

test("abstains with missing calibration or too little tag coverage", () => {
  const left = trial("calibration", "left", -3);
  const centre = trial("calibration", "centre", 0);
  const right = trial("calibration", "right", 3);
  const evaluation = trial("evaluation", "left", -3, "unclear", "B", "none", 6);
  assert.equal(evaluate([left, centre, evaluation]).calibrationReady, false);
  const result = evaluate([left, centre, right, evaluation]);
  assert.equal(result.calibrationReady, true);
  assert.equal(result.rows[0].tag, "unclear");
  assert.equal(result.total.taggedFrames, 6);
});
