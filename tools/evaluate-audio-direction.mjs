import { readFileSync } from "node:fs";
import { basename, dirname, resolve, relative, isAbsolute } from "node:path";
import { pathToFileURL } from "node:url";

const sectors = ["left", "centre", "right"];
const agreement = 0.75;
const minimumFrames = 3;

function readAudio(report, file) {
  const audio = report?.latestAudio;
  if (report?.version !== 1 || !audio || !Number.isSafeInteger(audio.frames) || audio.frames < 0 ||
      !Number.isSafeInteger(audio.missingDirection) || audio.missingDirection < 0 ||
      !audio.directions || typeof audio.directions !== "object" || Array.isArray(audio.directions)) {
    throw new Error(file + " must be a G2 Hardware Lab version 1 report with an audio trial.");
  }
  const tags = Object.entries(audio.directions).map(([tag, count]) => {
    if (tag.trim() === "" || !Number.isFinite(Number(tag)) || !Number.isSafeInteger(count) || count < 1) {
      throw new Error(file + " has an invalid direction histogram.");
    }
    return [Number(tag), count];
  });
  const tagged = tags.reduce((sum, [, count]) => sum + count, 0);
  if (tagged + audio.missingDirection !== audio.frames) {
    throw new Error(file + " has inconsistent direction and frame counts.");
  }
  return { frames: audio.frames, tagged, tags };
}

function loadTrials(input) {
  const file = resolve(input);
  const directory = dirname(file);
  const data = JSON.parse(readFileSync(file, "utf8"));
  if (data?.version !== 1 || !Array.isArray(data.trials) || data.trials.length === 0) {
    throw new Error("Expected a version 1 trial manifest with at least one trial.");
  }
  const reports = new Set();
  return data.trials.map((trial, index) => {
    if (typeof trial?.report !== "string" || typeof trial.room !== "string" || !trial.room.trim() ||
        typeof trial.stimulus !== "string" || !trial.stimulus.trim() ||
        !["calibration", "evaluation"].includes(trial.split) ||
        ![...sectors, "none"].includes(trial.truth) ||
        ![...sectors, "unclear"].includes(trial.sweep) ||
        !(trial.sweep === "unclear" ? trial.sweepConfidence === "none" :
          ["low", "medium", "high"].includes(trial.sweepConfidence))) {
      throw new Error("Invalid trial " + (index + 1) + ". Check the trial manifest format.");
    }
    const path = resolve(directory, trial.report);
    const offset = relative(directory, path);
    if (!offset || offset.startsWith("..") || isAbsolute(offset)) {
      throw new Error("Put each report in the trial manifest folder or a subfolder.");
    }
    if (reports.has(path.toLowerCase())) throw new Error("Repeated report in trial " + (index + 1) + ".");
    reports.add(path.toLowerCase());
    return { ...trial, audio: readAudio(JSON.parse(readFileSync(path, "utf8")), basename(path)) };
  });
}

function learnTags(calibration) {
  const bySector = sectors.map((sector) => calibration.filter((trial) =>
    trial.truth === sector && trial.audio.tagged >= minimumFrames));
  const ready = bySector.every((trials) => trials.length > 0);
  const mapping = new Map();
  if (!ready) return { ready, mapping };

  const weights = new Map();
  bySector.forEach((trials, sectorIndex) => {
    for (const { audio } of trials) {
      for (const [tag, count] of audio.tags) {
        const totals = weights.get(tag) ?? [0, 0, 0];
        totals[sectorIndex] += count / audio.frames / trials.length;
        weights.set(tag, totals);
      }
    }
  });
  for (const [tag, totals] of weights) {
    const top = Math.max(...totals);
    const sum = totals.reduce((a, b) => a + b, 0);
    if (top >= agreement * sum) mapping.set(tag, sectors[totals.indexOf(top)]);
  }
  return { ready, mapping };
}

function inferTags(audio, mapping) {
  const votes = new Map(sectors.map((sector) => [sector, 0]));
  for (const [tag, count] of audio.tags) {
    const sector = mapping.get(tag);
    if (sector) votes.set(sector, votes.get(sector) + count);
  }
  for (const [sector, count] of votes) {
    if (count >= minimumFrames && count >= audio.frames * agreement) return sector;
  }
  return "unclear";
}

function score(rows, predictionKey, confidenceKey) {
  return rows.reduce((stats, row) => {
    const expected = row.truth === "none" ? "unclear" : row.truth;
    const predicted = row[predictionKey];
    if (predicted === expected) stats.correct++;
    if (predicted === "unclear" && expected !== "unclear") stats.missedDirection++;
    if (predicted !== "unclear" && predicted !== expected) {
      stats.wrongDirection++;
      if (row[confidenceKey] === "high") stats.confidentlyWrong++;
    }
    return stats;
  }, { correct: 0, missedDirection: 0, wrongDirection: 0, confidentlyWrong: 0 });
}

export function evaluate(trials) {
  const calibration = trials.filter((trial) => trial.split === "calibration");
  const heldOut = trials.filter((trial) => trial.split === "evaluation");
  const { ready, mapping } = learnTags(calibration);
  const rows = heldOut.map(({ audio, ...trial }) => {
    const tag = inferTags(audio, mapping);
    const rescue = trial.sweep === "unclear" && tag !== "unclear";
    return { ...trial, frames: audio.frames, taggedFrames: audio.tagged, tag,
      tagConfidence: tag === "unclear" ? "none" : "high",
      hypothetical: rescue ? tag : trial.sweep, hypotheticalConfidence: rescue ? "high" : trial.sweepConfidence };
  });
  const calibrationRooms = [...new Set(calibration.map(({ room }) => room))];
  const evaluatedRooms = [...new Set(heldOut.map(({ room }) => room))];
  const groups = rows.reduce((map, row) => {
    const key = row.room + " / " + row.stimulus;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(row);
    return map;
  }, new Map());
  const comparisons = (subset) => ({
    trials: subset.length, frames: subset.reduce((sum, row) => sum + row.frames, 0),
    taggedFrames: subset.reduce((sum, row) => sum + row.taggedFrames, 0),
    sweep: score(subset, "sweep", "sweepConfidence"),
    tagOnly: score(subset, "tag", "tagConfidence"),
    sweepWithHypotheticalRescue: score(subset, "hypothetical", "hypotheticalConfidence")
  });
  return {
    calibrationTrials: calibration.length, calibrationReady: ready,
    calibrationRooms, evaluatedRooms,
    crossRoomHoldout: evaluatedRooms.length > 0 && evaluatedRooms.every((room) => !calibrationRooms.includes(room)),
    evaluatedTruths: [...new Set(rows.map(({ truth }) => truth))],
    tagMap: Object.fromEntries(mapping),
    total: comparisons(rows),
    byRoomAndStimulus: Object.fromEntries([...groups].map(([key, subset]) => [key, comparisons(subset)])),
    rows
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    if (process.argv.length !== 3) throw new Error("Usage: node tools/evaluate-audio-direction.mjs trials.json");
    console.log(JSON.stringify(evaluate(loadTrials(process.argv[2])), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
