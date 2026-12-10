export function compactText(value: string, maxLength = 36): string {
  if (value.length <= maxLength) {
    return value;
  }

  return value.slice(0, Math.max(0, maxLength - 3)) + "...";
}

export function formatPercent(value: number): string {
  return `${Math.round(value)}%`;
}

export function formatDbfs(value: number): string {
  if (!Number.isFinite(value)) {
    return "-- dBFS";
  }

  return `${value.toFixed(1)} dBFS`;
}

export function formatFrequency(value: number | null): string {
  if (value === null || !Number.isFinite(value) || value <= 0) {
    return "--";
  }

  if (value >= 1000) {
    return `${(value / 1000).toFixed(1)} kHz`;
  }

  return `${Math.round(value)} Hz`;
}

export function formatSeconds(value: number): string {
  return `${Math.max(0, value).toFixed(1)}s`;
}
