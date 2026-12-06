import { expect, it, vi } from 'vitest';
import type { Profile } from '$lib/domain/profile';
import { POST as ingestProfileFile } from '../../../routes/api/profile/ingest-file/+server';
import { attribution, scanPdf, textPdf } from './ai-engineering-reader-fixtures';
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

it('records field attribution from the real upload handler on paired PDFs', async () => {
	const outbound = vi
		.spyOn(globalThis, 'fetch')
		.mockRejectedValue(new Error('Network not allowed'));
	try {
		for (const [kind, source, twoColumn] of [
			['base-cv', 'cv', false],
			['two-column-cv', 'cv', true],
			['linkedin-export', 'linkedin', false]
		] as const) {
			const fixture = platformCase[source];
			const bytes = await textPdf(fixture.lines, twoColumn);
			const response = await ingestProfileFile({
				request: sourcePdfRequest(bytes, source)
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
			}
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
