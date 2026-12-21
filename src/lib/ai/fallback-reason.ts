import type { ApplicationLang } from '$lib/domain/application';
import { studioCopy } from '$lib/ux/studio-copy';

/** Why generate fell back to the deterministic builder. */
export type TailorFallbackReason =
	'no_provider' | 'incomplete' | 'ungrounded' | 'error' | 'page_limit';

export function tailorFallbackNotice(
	kind: 'CV' | 'Letter',
	templateName: string,
	via: 'deterministic' | 'llm',
	fallbackReason?: TailorFallbackReason,
	latencyMs?: number,
	lang: ApplicationLang = 'en'
): string {
	const d = studioCopy(lang).desk;
	const latency = typeof latencyMs === 'number' ? ` · ${latencyMs}ms` : '';
	const kindLabel = kind === 'CV' ? d.cv : d.letterShort;
	if (via === 'llm') {
		return kind === 'CV'
			? d.fallbackCvLlm(templateName, latency)
			: d.fallbackLetterLlm(templateName, latency);
	}
	switch (fallbackReason) {
		case 'no_provider':
			return kind === 'CV'
				? d.fallbackCvNoProvider(templateName, latency)
				: d.fallbackLetterNoProvider(templateName, latency);
		case 'incomplete':
			return d.fallbackIncomplete(kindLabel, templateName, latency);
		case 'page_limit':
			return d.fallbackCvPageLimit(templateName, latency);
		case 'ungrounded':
			return d.fallbackUngrounded(kindLabel, templateName, latency);
		case 'error':
			return d.fallbackError(kindLabel, templateName, latency);
		default:
			return kind === 'CV'
				? d.fallbackCvDeterministic(templateName, latency)
				: d.fallbackLetterDeterministic(templateName, latency);
	}
}
