import type { FitMap, FitOrigin, FitStatus } from './fit-map';

export type FitMapTextLabels = {
	provenance: string;
	mustHave: string;
	keyword: string;
	evidenced: string;
	weak: string;
	/** e.g. "não encontrei menção no seu perfil" — never a rejection. */
	notFound: string;
	moreEvidence: (extra: number) => string;
};

const ORIGIN_LABEL: Record<FitOrigin, keyof Pick<FitMapTextLabels, 'mustHave' | 'keyword'>> = {
	mustHave: 'mustHave',
	keyword: 'keyword'
};

function statusLabel(status: FitStatus, labels: FitMapTextLabels): string {
	if (status === 'evidenced') return labels.evidenced;
	if (status === 'weak') return labels.weak;
	return labels.notFound;
}

/**
 * Pure text rendering. The UI supplies PT/EN labels, including the not-found
 * phrasing. Citations are the literal quotes already on the map.
 */
export function fitMapToText(map: FitMap, labels: FitMapTextLabels): string {
	const lines: string[] = [labels.provenance, ''];
	let current: FitOrigin | null = null;
	for (const item of map.items) {
		if (item.origin !== current) {
			if (current) lines.push('');
			current = item.origin;
			lines.push(labels[ORIGIN_LABEL[item.origin]]);
		}
		lines.push(`- ${item.term} — ${statusLabel(item.status, labels)}`);
		if (item.status === 'not_found') continue;
		for (const ev of item.evidence) {
			lines.push(`  “${ev.quote}” (${ev.ref.path})`);
		}
		const extra = item.evidenceTotal - item.evidence.length;
		if (extra > 0) lines.push(`  ${labels.moreEvidence(extra)}`);
	}
	return lines.join('\n').trimEnd();
}
