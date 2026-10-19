import type { Result } from 'axe-core';

/** Impacts that fail the U-F0-7a axe gates (component + route). */
export const AXE_FAIL_IMPACTS = ['serious', 'critical'] as const;

export type AxeFailImpact = (typeof AXE_FAIL_IMPACTS)[number];

export type AxeTheme = 'light' | 'dark';

/**
 * Named waiver so a known product violation can stay unfixed.
 * Follow-up IDs are tracked in the PR / docs/testing.md — do not silently swallow rules.
 */
export type AxeException = {
	/** Follow-up id, e.g. QA-AXE-001 */
	id: string;
	ruleId: string;
	routeId: string;
	/** Omit to apply in every theme. */
	theme?: AxeTheme;
	reason: string;
};

export function isFailingAxeImpact(impact: Result['impact']): impact is AxeFailImpact {
	return impact === 'serious' || impact === 'critical';
}

function targetToString(target: Result['nodes'][number]['target']): string {
	return target.map((part) => (typeof part === 'string' ? part : JSON.stringify(part))).join(' ');
}

/** Prints rule id, impact, help, help URL, and each node target. */
export function formatAxeViolations(violations: Result[]): string {
	if (violations.length === 0) return '';
	return violations
		.map((violation) => {
			const targets = violation.nodes
				.map((node) => `    target: ${targetToString(node.target)}`)
				.join('\n');
			return [
				`[${violation.impact ?? 'unknown'}] ${violation.id}: ${violation.help}`,
				`    help: ${violation.helpUrl}`,
				targets
			].join('\n');
		})
		.join('\n');
}

export function partitionAxeViolations(
	violations: Result[],
	exceptions: readonly AxeException[],
	scope: { routeId: string; theme?: AxeTheme }
): { failing: Result[]; allowed: Result[]; staleExceptions: AxeException[] } {
	const failing: Result[] = [];
	const allowed: Result[] = [];
	const used = new Set<AxeException>();

	for (const violation of violations) {
		if (!isFailingAxeImpact(violation.impact)) continue;
		const match = exceptions.find(
			(exception) =>
				exception.ruleId === violation.id &&
				exception.routeId === scope.routeId &&
				(exception.theme === undefined || exception.theme === scope.theme)
		);
		if (match) {
			allowed.push(violation);
			used.add(match);
		} else {
			failing.push(violation);
		}
	}

	const staleExceptions = exceptions.filter((exception) => {
		if (exception.routeId !== scope.routeId) return false;
		if (exception.theme !== undefined && exception.theme !== scope.theme) return false;
		return !used.has(exception);
	});

	return { failing, allowed, staleExceptions };
}

export function formatAxeExceptions(exceptions: readonly AxeException[]): string {
	return exceptions
		.map(
			(exception) =>
				`${exception.id}: ${exception.ruleId} @ ${exception.routeId}` +
				`${exception.theme ? ` (${exception.theme})` : ''} — ${exception.reason}`
		)
		.join('\n');
}
