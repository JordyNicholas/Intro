/** Why generate fell back to the deterministic builder. */
export type TailorFallbackReason =
	| 'no_provider'
	| 'incomplete'
	| 'ungrounded'
	| 'error';

export function tailorFallbackNotice(
	kind: 'CV' | 'Letter',
	templateName: string,
	via: 'deterministic' | 'llm',
	fallbackReason?: TailorFallbackReason,
	latencyMs?: number
): string {
	const latency = typeof latencyMs === 'number' ? ` · ${latencyMs}ms` : '';
	if (via === 'llm') {
		return kind === 'CV'
			? `CV tailored with your AI connection using ${templateName}.${latency}`
			: `Letter tailored with ${templateName} (facts allowlisted).${latency}`;
	}
	switch (fallbackReason) {
		case 'no_provider':
			return kind === 'CV'
				? `CV built from profile using ${templateName} (deterministic — no AI connection).${latency}`
				: `Letter built with ${templateName} (deterministic — no AI connection).${latency}`;
		case 'incomplete':
			return `${kind} AI output was incomplete; used deterministic draft (${templateName}).${latency}`;
		case 'ungrounded':
			return `${kind} AI output failed grounding checks; used deterministic draft (${templateName}).${latency}`;
		case 'error':
			return `${kind} AI request failed; used deterministic draft (${templateName}).${latency}`;
		default:
			return kind === 'CV'
				? `CV built from profile using ${templateName} (deterministic).${latency}`
				: `Letter built with ${templateName} (deterministic).${latency}`;
	}
}
