export const soundProfiles = ["All", "Hum", "Mid", "Beep"] as const;

export type SoundProfile = (typeof soundProfiles)[number];

export interface FilterProfileDefinition {
  readonly name: SoundProfile;
  readonly minFrequency: number;
  readonly maxFrequency: number;
  readonly purpose: string;
}

export const filterProfiles: Record<SoundProfile, FilterProfileDefinition> = {
  All: {
    name: "All",
    minFrequency: 80,
    maxFrequency: 7000,
    purpose: "Broad ambient sound"
  },
  Hum: {
    name: "Hum",
    minFrequency: 40,
    maxFrequency: 500,
    purpose: "Fans, motors and low hum"
  },
  Mid: {
    name: "Mid",
    minFrequency: 300,
    maxFrequency: 2500,
    purpose: "General room and speech-like sound"
  },
  Beep: {
    name: "Beep",
    minFrequency: 1000,
    maxFrequency: 7000,
    purpose: "Alarms and electronic beeps"
  }
};

export function cycleSoundProfile(current: SoundProfile, delta: 1 | -1 = 1): SoundProfile {
  const index = soundProfiles.indexOf(current);
  return soundProfiles[(index + delta + soundProfiles.length) % soundProfiles.length];
}

