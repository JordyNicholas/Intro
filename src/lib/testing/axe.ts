import type { Result } from 'axe-core';

/** Impacts that fail the U-F0-7a axe gates (component + route). */
export const AXE_FAIL_IMPACTS = ['serious', 'critical'] as const;

export type AxeFailImpact = (typeof AXE_FAIL_IMPACTS)[number];

export type AxeTheme = 'light' | 'dark';

/**
 * Named waiver so a known product violation can stay unfixed.
 * Follow-up IDs are tracked in the PR / docs/testing.md — do not silently swallow rules.
 * `selector` is required and matches axe `node.target` strings node-by-node.
 */
export type AxeException = {
	/** Follow-up id, e.g. QA-AXE-001 */
	id: string;
	ruleId: string;
	routeId: string;
	/** Omit to apply in every theme. */
	theme?: AxeTheme;
	/**
	 * Exact axe `node.target` string(s) this waiver covers.
	 * A new node of the same rule/route outside this list fails the scan.
	 * A selector with no matching node is an orphan and also fails.
	 */
	selector: string | readonly string[];
	reason: string;
};

export type AxeOrphanSelector = {
	exception: AxeException;
	selector: string;
};

export function isFailingAxeImpact(impact: Result['impact']): impact is AxeFailImpact {
	return impact === 'serious' || impact === 'critical';
}

export function exceptionSelectors(exception: AxeException): string[] {
	return typeof exception.selector === 'string' ? [exception.selector] : [...exception.selector];
}

export function targetToString(target: Result['nodes'][number]['target']): string {
	return target.map((part) => (typeof part === 'string' ? part : JSON.stringify(part))).join(' ');
}

function exceptionApplies(
	exception: AxeException,
	scope: { routeId: string; theme?: AxeTheme }
): boolean {
	if (exception.routeId !== scope.routeId) return false;
	if (exception.theme !== undefined && exception.theme !== scope.theme) return false;
	return true;
}

function withNodes(violation: Result, nodes: Result['nodes']): Result {
	return { ...violation, nodes };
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

export function formatOrphanSelectors(orphans: readonly AxeOrphanSelector[]): string {
	return orphans
		.map(
			(orphan) =>
				`${orphan.exception.id}: orphan selector ${orphan.selector} @ ${orphan.exception.routeId}`
		)
		.join('\n');
}

/**
 * Split serious/critical nodes into allowed (exact selector match) vs failing.
 * Selectors on the scoped route that match no node are orphans.
 */
export function partitionAxeViolations(
	violations: Result[],
	exceptions: readonly AxeException[],
	scope: { routeId: string; theme?: AxeTheme }
): {
	failing: Result[];
	allowed: Result[];
	orphanSelectors: AxeOrphanSelector[];
} {
	const failing: Result[] = [];
	const allowed: Result[] = [];
	const used = new Set<string>();
	const scoped = exceptions.filter((exception) => exceptionApplies(exception, scope));

	for (const violation of violations) {
		if (!isFailingAxeImpact(violation.impact)) continue;
		const unmatched: Result['nodes'] = [];
		const matched: Result['nodes'] = [];

		for (const node of violation.nodes) {
			const target = targetToString(node.target);
			const hit = scoped.find(
				(exception) =>
					exception.ruleId === violation.id && exceptionSelectors(exception).includes(target)
			);
			if (hit) {
				used.add(`${hit.id}\0${target}`);
				matched.push(node);
			} else {
				unmatched.push(node);
			}
		}

		if (matched.length > 0) allowed.push(withNodes(violation, matched));
		if (unmatched.length > 0) failing.push(withNodes(violation, unmatched));
	}

	const orphanSelectors: AxeOrphanSelector[] = [];
	for (const exception of scoped) {
		for (const selector of exceptionSelectors(exception)) {
			if (!used.has(`${exception.id}\0${selector}`)) {
				orphanSelectors.push({ exception, selector });
			}
		}
	}

	return { failing, allowed, orphanSelectors };
}

export function formatAxeExceptions(exceptions: readonly AxeException[]): string {
	return exceptions
		.map((exception) => {
			const selectors = exceptionSelectors(exception).join(', ');
			return (
				`${exception.id}: ${exception.ruleId} @ ${exception.routeId}` +
				`${exception.theme ? ` (${exception.theme})` : ''} [${selectors}] — ${exception.reason}`
			);
		})
		.join('\n');
}
