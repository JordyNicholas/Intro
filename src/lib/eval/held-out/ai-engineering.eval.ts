import { expect, it, vi } from 'vitest';
import type { Profile } from '$lib/domain/profile';
import { candidateHistory } from '$lib/cv/tailor-schema';
import { previewLinkedInDateReview } from '$lib/profile/linkedin-date-review';
import { anchorPostingRequirements, retrievalEvidence } from '$lib/retrieval/contracts';
import { resolveProfileReviewOrder } from '$lib/profile/review-order';
import { POST as ingestProfileFile } from '../../../routes/api/profile/ingest-file/+server';
import { createHash } from 'node:crypto';
import { readCvLayout } from '$lib/profile/cv-layout';
import { parseStoredProfile } from '$lib/profile/slots';
import { extractTextFromFile } from '$lib/profile/parse-document';
import { structureUploadedProfile } from '$lib/profile/structure-upload';
import { attribution, scanPdf, textPdf, textDocx } from './ai-engineering-reader-fixtures';
import { AI_ENGINEERING_FIXTURE_VERSION, platformCase } from './ai-engineering-fixtures';

function sourcePdfRequest(bytes: Uint8Array, source: 'cv' | 'linkedin') {
	const form = new FormData();
	form.set('file', new File([new Uint8Array(bytes)], `${source}.pdf`, { type: 'application/pdf' }));
	form.set('source', source);
	form.set('lang', 'pt');
	return new Request('http://localhost/api/profile/ingest-file', { method: 'POST', body: form });
}

it('labels conflicting role dates, cross-language evidence, and a true gap independently', () => {
	expect(platformCase.cv.lines.some((line) => line.includes(platformCase.cv.earlierStart))).toBe(
		true
	);
	expect(
		platformCase.linkedin.lines.some((line) => line.includes(platformCase.linkedin.earlierStart))
	).toBe(true);
	expect(platformCase.cv.earlierStart).not.toBe(platformCase.linkedin.earlierStart);
	expect(platformCase.conflict).toEqual({ field: 'start', owner: 'systems', expected: 'review' });
	const allowed = new Set<string>(
		[...platformCase.roles, ...platformCase.evidence].map(({ id }) => id)
	);
	expect(
		platformCase.requirements.map(({ sourceLine }) => platformCase.posting.lines[sourceLine])
	).toEqual(platformCase.posting.lines);
	expect(
		platformCase.requirements.every(({ evidence }) => evidence.every((id) => allowed.has(id)))
	).toBe(true);
	expect(platformCase.requirements.find(({ id }) => id === 'production')).toMatchObject({
		expected: 'partial',
		evidence: ['staging-release']
	});
	expect(platformCase.requirements.find(({ id }) => id === 'kubernetes')).toMatchObject({
		expected: 'gap',
		evidence: []
	});
	expect(platformCase.draft.supported).toContain('staging');
});

it('requires field attribution from the real upload handler on PDF and DOCX layouts', async () => {
	const outbound = vi
		.spyOn(globalThis, 'fetch')
		.mockRejectedValue(new Error('Network not allowed'));
	try {
		for (const [kind, source, twoColumn] of [
			['base-cv', 'cv', false],
			['two-column-cv', 'cv', true],
			['base-cv-docx', 'cv', false],
			['linkedin-export', 'linkedin', false]
		] as const) {
			const fixture = platformCase[source];
			const docx = kind === 'base-cv-docx';
			const bytes = docx ? await textDocx() : await textPdf(fixture.lines, twoColumn);
			const request = docx
				? (() => {
						const form = new FormData();
						form.set(
							'file',
							new File([new Uint8Array(bytes)], 'cv.docx', {
								type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
							})
						);
						form.set('source', 'cv');
						form.set('lang', 'pt');
						return new Request('http://localhost/api/profile/ingest-file', {
							method: 'POST',
							body: form
						});
					})()
				: sourcePdfRequest(bytes, source);
			const response = await ingestProfileFile({
				request
			} as Parameters<typeof ingestProfileFile>[0]);
			expect(response.status).toBe(200);
			const result = (await response.json()) as {
				ok: boolean;
				via: string;
				parser: string;
				profile: Profile;
			};
			expect(result).toMatchObject({
				ok: true,
				via: 'deterministic',
				parser: source === 'linkedin' ? 'linkedin-pdf' : 'cv'
			});
			expect(result.profile.identity.fullName).toBe('Luisa Exemplo');
			const scores = attribution(result.profile, fixture.earlierStart);
			const outline = result.profile.rawSources[0]?.cvSectionOrder;
			if (source === 'linkedin') {
				expect(outline).toBeUndefined();
				expect(result.profile.experience.every((role) => !role.documentOrigin)).toBe(true);
			} else {
				expect(outline).toEqual(platformCase.cv.headers);
				const stored = parseStoredProfile(JSON.stringify(result.profile))!;
				const layout = await readCvLayout(new Uint8Array(bytes), docx ? 'docx' : 'pdf');
				const fileDigest = createHash('sha256').update(bytes).digest('hex');
				const evidence = await retrievalEvidence(stored);
				for (const role of stored.experience) {
					const origin = role.documentOrigin!;
					expect(origin.documentRevision).toBe(fileDigest);
					expect(origin.kind).toBe(docx ? 'docx' : 'pdf');
					for (const entry of evidence.filter(({ owner }) => owner?.id === role.id)) {
						const ref = entry.source.document!;
						const line = layout.lines.find(({ id }) => id === ref.line)!;
						expect(ref.documentRevision).toBe(fileDigest);
						expect(line.text).toContain(entry.text);
						expect(line.container).toBe(docx ? 'body' : 'p1');
						expect(line.page).toBe(docx ? undefined : 1);
					}
				}
			}
			expect(result.profile.experience).toHaveLength(platformCase.roles.length);
			expect(scores).toEqual({
				laterEmployer: true,
				laterDates: true,
				laterAchievement: true,
				earlierEmployer: true,
				earlierDates: true,
				earlierAchievement: true,
				noCrossRoleTransfer: true,
				certificationMetadata: true
			});
			const cvOrderMatched =
				source === 'cv' && JSON.stringify(outline) === JSON.stringify(platformCase.cv.headers);
			process.stdout.write(
				`${JSON.stringify({
					eval: 'synthetic-import-attribution',
					fixtureVersion: AI_ENGINEERING_FIXTURE_VERSION,
					fixture: platformCase.id,
					kind,
					parser: result.parser,
					scores,
					...(source === 'cv' ? { cvOrderMatched } : {})
				})}\n`
			);
		}
		expect(outbound).not.toHaveBeenCalled();
	} finally {
		outbound.mockRestore();
	}
});

it('previews a LinkedIn date conflict against an already reviewed CV without promoting it', async () => {
	async function upload(source: 'cv' | 'linkedin') {
		const response = await ingestProfileFile({
			request: sourcePdfRequest(await textPdf(platformCase[source].lines), source)
		} as Parameters<typeof ingestProfileFile>[0]);
		expect(response.status).toBe(200);
		const result = (await response.json()) as { profile: Profile; parser: string; via: string };
		expect(result.via).toBe('deterministic');
		expect(result.parser).toBe(source === 'cv' ? 'cv' : 'linkedin-pdf');
		return result.profile;
	}
	const reviewed = await upload('cv');
	// Model the user fixing the two rows in Review. The baseline CV mapper still misses
	// the role fields in this particular layout; don't pretend its upload got them right.
	reviewed.experience = platformCase.roles.map((role) => ({
		id: role.id,
		company: role.employer,
		title: role.title,
		start: 'start' in role ? role.start : '2021-01',
		end: role.end,
		bullets: [role.achievement]
	}));
	const linkedin = await upload('linkedin');
	const preview = previewLinkedInDateReview(reviewed, linkedin, 'linkedin-pdf');
	expect(preview.conflicts).toEqual([
		{
			field: 'start',
			current: { roleId: 'systems', value: '2021-01' },
			incoming: {
				roleId: linkedin.experience.find(({ title }) => title === platformCase.roles[1].title)?.id,
				value: platformCase.linkedin.earlierStart,
				source: expect.objectContaining({ kind: 'pdf', label: 'LinkedIn PDF · linkedin.pdf' })
			}
		}
	]);
	expect(preview.profile.experience).toEqual(reviewed.experience);
	expect(resolveProfileReviewOrder(preview.profile.rawSources)).toEqual(
		resolveProfileReviewOrder(reviewed.rawSources)
	);
	expect(
		candidateHistory(preview.profile).some(({ text }) =>
			text.includes(platformCase.linkedin.earlierStart)
		)
	).toBe(false);
	expect(candidateHistory(preview.profile).some(({ text }) => text === '2021-01')).toBe(true);

	const searchable = await retrievalEvidence(preview.profile);
	const earlier = searchable.filter(({ owner }) => owner?.id === 'systems');
	expect(earlier.length).toBeGreaterThan(0);
	expect(earlier.every(({ owner }) => owner?.start === '2021-01')).toBe(true);
	expect(JSON.stringify(searchable)).not.toContain(platformCase.linkedin.earlierStart);
	for (const label of platformCase.evidence) {
		const matches = searchable.filter(
			({ text, owner }) =>
				text === label.text && (label.owner === 'skills' ? !owner : owner?.id === label.owner)
		);
		expect(matches.map(({ id }) => id)).toHaveLength(1);
	}

	const repeated = previewLinkedInDateReview(
		preview.profile,
		await upload('linkedin'),
		'linkedin-pdf'
	);
	expect(repeated.profile.experience).toEqual(reviewed.experience);
	expect(repeated.profile.rawSources).toHaveLength(preview.profile.rawSources.length);
	expect(
		repeated.conflicts.map(({ field, current, incoming }) => [field, current, incoming.value])
	).toEqual(
		preview.conflicts.map(({ field, current, incoming }) => [field, current, incoming.value])
	);
});

it('records the scan-only upload outcome without a text-layer shortcut', async () => {
	const response = await ingestProfileFile({
		request: sourcePdfRequest(await scanPdf(), 'cv')
	} as Parameters<typeof ingestProfileFile>[0]);
	const result = (await response.json()) as { ok: boolean; code?: string; profile?: Profile };
	const scanRole = platformCase.roles[0];
	const seen = result.profile?.experience.find(({ title }) => title === scanRole.title);
	if (response.status === 200) {
		expect(result.ok).toBe(true);
		expect(result.profile?.identity.fullName).toBe('Luisa Exemplo');
	} else {
		expect(response.status).toBe(422);
		expect(result).toMatchObject({ ok: false, code: 'empty_text' });
	}
	process.stdout.write(
		`${JSON.stringify({
			eval: 'synthetic-scan-intake',
			fixtureVersion: AI_ENGINEERING_FIXTURE_VERSION,
			outcome: response.status === 200 ? 'readable' : 'paste_recovery',
			...(result.profile
				? {
						scores: {
							employer: seen?.company === scanRole.employer,
							dates: seen?.start === scanRole.start && seen.end === scanRole.end,
							achievement: seen?.bullets.includes(scanRole.achievement) ?? false
						}
					}
				: {})
		})}\n`
	);
});

it('anchors the English job requirements without changing their literal claims or turning them into evidence', async () => {
	const lines = [platformCase.posting.title, ...platformCase.posting.lines];
	const text = lines.join('\n');
	const priorities = ['context', 'required', 'required', 'required', 'preferred'] as const;
	const { requirements, rejected } = await anchorPostingRequirements(
		{ id: platformCase.id, text },
		lines.map((quote, index) => {
			const start = lines.slice(0, index).reduce((offset, line) => offset + line.length + 1, 0);
			return { quote, start, end: start + quote.length, priority: priorities[index]! };
		})
	);
	expect(rejected).toEqual([]);
	expect(requirements.map(({ priority }) => priority)).toEqual(priorities);
	expect(requirements.map(({ quote }) => quote)).toEqual(lines);
	expect(requirements[0]?.priority).toBe('context'); // Senior title does not set experience years.
	expect(requirements[1]?.quote).toBe('Experience: 0–5 years.');
	expect(requirements.every(({ source }) => source.kind === 'posting')).toBe(true);
});

it('keeps legacy role mappings for incomplete layouts and separate projects', async () => {
	const cases = [
		[
			...platformCase.cv.lines,
			'Projects',
			'Operations Tool | Example | 2020 - 2021',
			'- Built a separate reporting tool.'
		],
		platformCase.cv.lines.flatMap((line, index) =>
			index === 9 ? [line, 'continued without a list marker'] : [line]
		)
	];
	for (const lines of cases) {
		const bytes = await textPdf(lines);
		const { text } = await extractTextFromFile(new Uint8Array(bytes), 'cv.pdf');
		const baseline = structureUploadedProfile(text, {
			filename: 'cv.pdf',
			kind: 'pdf',
			source: 'cv'
		}).profile;
		const result = await ingestProfileFile({ request: sourcePdfRequest(bytes, 'cv') } as Parameters<
			typeof ingestProfileFile
		>[0]);
		expect(result.status).toBe(200);
		const { profile } = (await result.json()) as { profile: Profile };
		const withoutIds = (roles: Profile['experience']) => roles.map(({ id: _id, ...role }) => role);
		expect(withoutIds(profile.experience)).toEqual(withoutIds(baseline.experience));
	}
});
