export class AnalysisThrottle {
  private lastRunAt = Number.NEGATIVE_INFINITY;

  constructor(private readonly intervalMs: number) {}

  shouldRun(timestamp: number): boolean {
    if (!Number.isFinite(timestamp)) {
      return false;
    }

    if (timestamp - this.lastRunAt < this.intervalMs) {
      return false;
    }

    this.lastRunAt = timestamp;
    return true;
  }

  reset(): void {
    this.lastRunAt = Number.NEGATIVE_INFINITY;
  }
}

