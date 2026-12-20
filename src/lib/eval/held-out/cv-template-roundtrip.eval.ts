import { PDFDocument } from 'pdf-lib';
import { expect, it, vi } from 'vitest';
import { downloadCvDocx, downloadCvPdf } from '$lib/cv/export';
import { tailorCv } from '$lib/cv/tailor';
import type { Profile } from '$lib/domain/profile';
import { CURATED_TEMPLATES } from '$lib/domain/template';
import { captureCvDraftLayout } from '$lib/export/draft-layout';
import { saveBlob } from '$lib/export/save-blob';
import { readCvLayout } from '$lib/profile/cv-layout';
import { mapCvLayoutRoles } from '$lib/profile/cv-layout-roles';
import { extractTextFromFile } from '$lib/profile/parse-document';
import { POST as ingestFile } from '../../../routes/api/profile/ingest-file/+server';
import {
	normalizeCvField as normalize,
	scoreCvRoles,
	sortedCvBullets as sortedBullets,
	type ScoredCvRole
} from './cv-role-score';
import { releaseCases } from './fixtures';
import { round, summarize } from './performance-metrics';

vi.mock('$lib/export/save-blob', () => ({ saveBlob: vi.fn() }));

const templates = CURATED_TEMPLATES.filter((template) => template.kind === 'curated');
const version = 'cv-template-roundtrip-v5';

function profileFor(lang: 'en' | 'pt') {
	const fixture = releaseCases.find((fixture) => fixture.lang === lang)!;
	const profile = structuredClone(fixture.profile);
	// Keep the document headline from accidentally satisfying a missing role title.
	delete profile.identity.headline;
	if (lang === 'en') {
		profile.experience.push({
			id: 'catalogue',
			company: 'Juniper Archives',
			title: 'Records Assistant',
			start: '2021',
			end: '2023',
			bullets: ['Catalogued intake forms for the regional archive']
		});
		profile.education.push({
			id: 'degree',
			school: 'Example Technical College',
			degree: 'Diploma in Information Systems',
			start: '2018',
			end: '2020',
			details: []
		});
	}
	return { fixture, profile };
}

async function sampleLane<T>(run: () => Promise<T>) {
	const elapsed = [];
	let output!: T;
	for (let i = 0; i < 6; i++) {
		const start = performance.now();
		output = await run();
		elapsed.push(performance.now() - start);
	}
	return {
		output,
		firstInProcessMs: round(elapsed[0]!),
		warmMedianMs: summarize(elapsed.slice(1)).p50
	};
}

type Handler = (event: { request: Request }) => Response | Promise<Response>;

it('separates misattribution, missing fields, and an intentional abstention', () => {
	const expected = [
		{
			company: 'A',
			title: 'Engineer',
			titleInArtifact: true,
			start: '2020',
			end: '2022',
			bullets: ['Built a tool']
		},
		{
			company: 'B',
			title: 'Analyst',
			titleInArtifact: false,
			start: '2023',
			end: '2024',
			bullets: ['Wrote a report']
		}
	];
	expect(
		scoreCvRoles(expected, [
			{ company: 'A', title: 'Engineer', start: '2020', end: '2024', bullets: ['Wrote a report'] },
			{ company: 'B', start: '2023', bullets: ['Built a tool'] }
		])
	).toMatchObject({
		rolesMatched: 2,
		titlesMatched: 1,
		titlesWrong: 0,
		dateRangesMatched: 0,
		dateRangesWrong: 1,
		bulletsMatched: 0,
		bulletsAssignedElsewhere: 2
	});
	expect(scoreCvRoles(expected, []).rolesMatched).toBe(0);
});

it.each(templates)(
	'round-trips the built-in $name exports through Base CV import',
	async (template) => {
		const lang = template.defaultLang ?? 'en';
		const { fixture, profile } = profileFor(lang);
		const outbound = vi
			.spyOn(globalThis, 'fetch')
			.mockRejectedValue(new Error('Network not allowed'));
		try {
			const { html } = await tailorCv(
				{ lang, template, profile, job: fixture.job, jobSpec: fixture.jobSpec },
				null
			);
			const layout = captureCvDraftLayout(html, template);
			const downloads = vi.mocked(saveBlob);
			downloads.mockClear();
			await downloadCvPdf({ html, layout, filename: 'roundtrip.pdf' });
			await downloadCvDocx({ html, layout, filename: 'roundtrip.docx' });
			expect(downloads.mock.calls.map(([, filename]) => filename)).toEqual([
				'roundtrip.pdf',
				'roundtrip.docx'
			]);

			for (const [blob, filename] of downloads.mock.calls) {
				const bytes = new Uint8Array(await blob.arrayBuffer());
				const kind = filename.endsWith('.pdf') ? 'pdf' : 'docx';
				const pages = kind === 'pdf' ? (await PDFDocument.load(bytes)).getPageCount() : undefined;
				const upload = await sampleLane(async () => {
					const form = new FormData();
					form.set('file', new File([bytes], filename));
					form.set('source', 'cv');
					form.set('lang', lang);
					const request = new Request('http://localhost/api/profile/ingest-file', {
						method: 'POST',
						body: form
					});
					const response = await (ingestFile as Handler)({ request });
					const result = await response.json();
					expect(response.status, filename).toBe(200);
					expect(result).toMatchObject({ ok: true, via: 'deterministic', parser: 'cv' });
					return result.profile as Profile;
				});
				const candidate = await sampleLane(async () => {
					const structure = await readCvLayout(new Uint8Array(bytes), kind);
					return { roles: mapCvLayoutRoles(structure), emptyPages: structure.emptyPages };
				});
				// Check the file itself before scoring a parser. An omitted export field cannot
				// be recovered by a better import. These synthetic phrases are unique on purpose.
				const { text } = await extractTextFromFile(new Uint8Array(bytes), filename);
				const artifact = normalize(text);
				expect(artifact).toContain(profile.identity.fullName);
				const expected = profile.experience.map((role) => {
					expect(artifact).toContain(role.company);
					expect(artifact).toContain(`${role.start} – ${role.end}`);
					for (const bullet of role.bullets) expect(artifact).toContain(normalize(bullet));
					expect(artifact, `${template.id} ${kind}: role title must survive export`).toContain(
						role.title
					);
					return { ...role, titleInArtifact: true };
				});
				const { output: parsed, ...uploadTiming } = upload;
				const { output: structural, ...candidateTiming } = candidate;
				const uploadScore = scoreCvRoles(expected, parsed.experience);
				const structuralScore = scoreCvRoles(expected, structural.roles ?? []);

				const bulletCount = expected.reduce((total, role) => total + role.bullets.length, 0);
				if (template.id === 'br-estrategico') expect(html.match(/<li>/g)).toHaveLength(bulletCount);

				const label = `${template.id} / ${kind}`;
				expect(normalize(parsed.identity.fullName), label).toBe(
					normalize(profile.identity.fullName)
				);
				// Verify every role's own exact fields. Manual tailoring can reorder bullets but
				// cannot turn unrelated sections into new roles or replace one bullet with another.
				const reportFields = ({ company, title, start, end, bullets }: ScoredCvRole) => ({
					company,
					title,
					start,
					end,
					accomplishments: sortedBullets(bullets)
				});
				expect(parsed.experience.map(reportFields), label).toEqual(expected.map(reportFields));

				expect(structural.emptyPages).toEqual([]);
				expect(structuralScore).toMatchObject({
					unexpectedRoles: 0,
					duplicateRoles: 0,
					titlesWrong: 0,
					dateRangesWrong: 0,
					bulletsAssignedElsewhere: 0
				});
				process.stdout.write(
					`${JSON.stringify({
						eval: version,
						template: template.id,
						lang,
						kind,
						pages,
						expected: {
							roles: expected.length,
							titlesOnSourceProfile: expected.length,
							titlesInArtifact: expected.filter((role) => role.titleInArtifact).length,
							dateRanges: expected.length,
							bullets: expected.reduce((total, role) => total + role.bullets.length, 0)
						},
						upload: {
							identityMatched:
								normalize(parsed.identity.fullName) === normalize(profile.identity.fullName),
							...uploadScore,
							...uploadTiming
						},
						structural: {
							abstained: structural.roles === undefined,
							...structuralScore,
							...candidateTiming
						}
					})}\n`
				);
			}
			expect(outbound).not.toHaveBeenCalled();
		} finally {
			outbound.mockRestore();
		}
	}
);
