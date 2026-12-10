export type FrequencyBand = "Low" | "Low-mid" | "Mid" | "High-mid" | "High";
export type NoiseState = "Quiet" | "Low" | "Moderate" | "Loud" | "Very loud";

export function classifyFrequencyBand(frequencyHz: number | null): FrequencyBand {
  if (frequencyHz === null || !Number.isFinite(frequencyHz) || frequencyHz < 300) {
    return "Low";
  }

  if (frequencyHz < 700) {
    return "Low-mid";
  }

  if (frequencyHz < 2000) {
    return "Mid";
  }

  if (frequencyHz < 4000) {
    return "High-mid";
  }

  return "High";
}

export function classifyNoiseState(levelPercent: number): NoiseState {
  if (levelPercent < 8) {
    return "Quiet";
  }

  if (levelPercent < 28) {
    return "Low";
  }

  if (levelPercent < 58) {
    return "Moderate";
  }

  if (levelPercent < 82) {
    return "Loud";
  }

  return "Very loud";
}
