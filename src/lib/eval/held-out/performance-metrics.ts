export const warmRuns = 20;

export function round(value: number): number {
	return Math.round(value * 100) / 100;
}

/** Nearest rank; callers collect at least one warm sample. */
export function summarize(values: number[]): { p50: number; p95: number } {
	const sorted = values.toSorted((a, b) => a - b);
	const nearestRank = (fraction: number) => round(sorted[Math.ceil(sorted.length * fraction) - 1]!);
	return { p50: nearestRank(0.5), p95: nearestRank(0.95) };
}
