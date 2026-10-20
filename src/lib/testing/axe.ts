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
	 * Exact axe `node.target` string, or a `[data-harness-cell]` selector
	 * (hashes `.svelte-xxxx` are ignored). One selector covers at most one
	 * node; CSS classes match as whole tokens (`.chip-btn` ≠ `.chip-btn-active`).
	 * A new node of the same rule/route outside this list fails. A selector
	 * with no matching node is an orphan.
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

const SVELTE_HASH = /\.svelte-[a-z0-9]+/gi;

export function stripSvelteHashes(selector: string): string {
	return selector.replace(SVELTE_HASH, '');
}

/** Cell id from an axe target that used data-harness-cell, #harness-id, or component/state/theme. */
export function harnessCellIdFromAxeTarget(target: string): string | null {
	const cell = /data-harness-cell="([^"]+)"/.exec(target);
	if (cell) return cell[1];
	const byId = /(?:#harness-|\[id="harness-)([a-z0-9-]+)/.exec(target);
	if (byId) return byId[1];
	const component = /data-harness-component="([^"]+)"/.exec(target);
	const state = /data-harness-state="([^"]+)"/.exec(target);
	const theme = /data-harness-theme="([^"]+)"/.exec(target);
	if (component && state && theme) return `${component[1]}--${state[1]}--${theme[1]}`;
	return null;
}

/**
 * Exact target, hash-stripped equality, or `[data-harness-cell="id"] inner`.
 * Route exceptions stay exact; harness exceptions drop `.svelte-xxxx`.
 */
export function cssClassTokens(selector: string): string[] {
	return [...selector.matchAll(/\.((?:[a-zA-Z_-]|\\:)[\w-]*)/g)].map((match) =>
		match[1].replace(/\\/g, '')
	);
}

export function hasWholeCssClass(target: string, className: string): boolean {
	const escaped = className.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	return new RegExp(`\\.${escaped}(?![\\w-])`).test(target);
}

export function axeTargetMatches(target: string, selector: string): boolean {
	if (target === selector) return true;
	if (stripSvelteHashes(target) === stripSvelteHashes(selector)) return true;
	const cellMatch = /\[data-harness-cell="([^"]+)"\]/.exec(selector);
	if (!cellMatch) return false;
	if (harnessCellIdFromAxeTarget(target) !== cellMatch[1]) return false;
	const inner = stripSvelteHashes(selector.slice(cellMatch.index + cellMatch[0].length))
		.replace(/^[\s>]+/, '')
		.replace(/\s+/g, ' ')
		.trim();
	if (!inner) return true;
	const strippedTarget = stripSvelteHashes(target).replace(/\s+/g, ' ');
	const tokens = cssClassTokens(inner);
	if (tokens.length === 0) return strippedTarget.includes(inner);
	return tokens.every((cls) => hasWholeCssClass(strippedTarget, cls));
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
			let matchedSelector: string | undefined;
			const hit = scoped.find((exception) => {
				if (exception.ruleId !== violation.id) return false;
				matchedSelector = exceptionSelectors(exception).find(
					(sel) => axeTargetMatches(target, sel) && !used.has(`${exception.id}\0${sel}`)
				);
				return matchedSelector !== undefined;
			});
			if (hit && matchedSelector) {
				used.add(`${hit.id}\0${matchedSelector}`);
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
