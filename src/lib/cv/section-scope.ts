import type { CvDraftSection } from './build';
import type { GenerationWarning, TailorSection } from './tailor-schema';

/** Exact canonical lines: preserve qualifiers, punctuation, levels and link targets. */
function lines(body: string): string[] {
	return body
		.replace(/\r\n/g, '\n')
		.split('\n')
		.map((line) => line.normalize('NFC').trim())
		.filter(Boolean);
}

/**
 * The supported candidate history alone cannot authorize cross-section edits.
 * For the approved draft, education, leadership, languages and links remain
 * indivisible canonical source records. Skills may select/reorder literal
 * fitted lines, but listed language levels and required skill lines must stay. Summary remains
 * a separately audited prose proposal.
 */
export function scopeCvSectionProposals(
	draft: readonly CvDraftSection[],
	proposals: readonly TailorSection[],
	protectedSkills: readonly string[] = []
): { offered: TailorSection[]; accepted: TailorSection[]; warnings: GenerationWarning[] } {
	const offeredById = new Map(
		draft.filter(({ id }) => id !== 'experience').map((s) => [s.id as string, s])
	);
	const counts = new Map<string, number>();
	for (const section of proposals) counts.set(section.id, (counts.get(section.id) ?? 0) + 1);
	const offered: TailorSection[] = [];
	const accepted: TailorSection[] = [];
	const warnings: GenerationWarning[] = [];
	let omittedUnknown = false;
	for (const proposal of proposals) {
		const source = offeredById.get(proposal.id);
		if (!source) {
			omittedUnknown = true;
			continue;
		}
		offered.push(proposal);
		if ((counts.get(proposal.id) ?? 0) !== 1) {
			if (!warnings.some((w) => w.sectionId === proposal.id))
				warnings.push({
					kind: 'unsupported_claim',
					sectionId: proposal.id,
					message: 'Duplicate section proposal ignored; original section kept.'
				});
			continue;
		}
		const content = proposal.content.trim();
		let scoped: string | undefined;
		if (source.id === 'summary') {
			if (content.length > 8) scoped = content;
		} else if (source.id === 'skills') {
			const sourceLines = lines(source.body);
			const selected = lines(content);
			const remaining = [...sourceLines];
			const valid =
				selected.length > 0 &&
				selected.every((line) => {
					const at = remaining.indexOf(line);
					if (at < 0) return false;
					remaining.splice(at, 1);
					return true;
				});
			const retained = protectedSkills
				.map((line) => line.normalize('NFC').trim())
				.filter((line) => sourceLines.includes(line))
				.every((line) => selected.includes(line));
			if (valid && retained) scoped = selected.join('\n');
		} else if (
			content.replace(/\r\n/g, '\n').normalize('NFC') ===
			source.body.replace(/\r\n/g, '\n').normalize('NFC').trim()
		) {
			scoped = source.body;
		}
		if (scoped !== undefined) {
			accepted.push({ ...proposal, title: source.heading, content: scoped });
		} else {
			warnings.push({
				kind: 'unsupported_claim',
				sectionId: source.id,
				message: 'Section proposal did not match its own verified source; original section kept.'
			});
		}
	}
	if (omittedUnknown)
		warnings.push({
			kind: 'unsupported_claim',
			message: 'Provider returned an unoffered section; ignored.'
		});
	return { offered, accepted, warnings };
}
