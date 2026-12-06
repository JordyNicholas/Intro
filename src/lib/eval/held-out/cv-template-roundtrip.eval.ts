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
import { releaseCases } from './fixtures';
import { round, summarize } from './performance-metrics';

vi.mock('$lib/export/save-blob', () => ({ saveBlob: vi.fn() }));

const templates = CURATED_TEMPLATES.filter((template) => template.kind === 'curated');
const version = 'cv-template-roundtrip-v4';
type Role = Pick<Profile['experience'][number], 'company' | 'title' | 'start' | 'end' | 'bullets'>;
type GoldRole = Role & { titleInArtifact: boolean };

function normalize(value = '') {
	return value.normalize('NFC').replace(/\s+/g, ' ').trim();
}

function sortedBullets(bullets: readonly string[]) {
	return bullets.map(normalize).sort();
}

function score(expected: readonly GoldRole[], actual: readonly Role[]) {
	const metrics = {
		rolesMatched: 0,
		duplicateRoles: 0,
		unexpectedRoles: 0,
		titlesMatched: 0,
		titlesWrong: 0,
		dateRangesMatched: 0,
		dateRangesWrong: 0,
		bulletsMatched: 0,
		rolesWithExactBullets: 0,
		bulletsAssignedElsewhere: 0
	};
	const byCompany = (role: Role) => normalize(role.company);
	metrics.unexpectedRoles = actual.filter(
		(role) => !expected.some((gold) => byCompany(gold) === byCompany(role))
	).length;
	for (const gold of expected) {
		// These fixtures use unique employers. A duplicate is not an unambiguous match.
		const owners = actual.filter((role) => byCompany(role) === byCompany(gold));
		const owner = owners.length === 1 ? owners[0] : undefined;
		if (owners.length > 1) metrics.duplicateRoles += owners.length - 1;
		if (owner) {
			metrics.rolesMatched++;
			if (gold.titleInArtifact && normalize(owner.title) === normalize(gold.title)) {
				metrics.titlesMatched++;
			} else if (normalize(owner.title)) {
				metrics.titlesWrong++;
			}
			const start = normalize(owner.start);
			const end = normalize(owner.end);
			if (start === normalize(gold.start) && end === normalize(gold.end)) {
				metrics.dateRangesMatched++;
			} else if (
				(start && start !== normalize(gold.start)) ||
				(end && end !== normalize(gold.end))
			) {
				metrics.dateRangesWrong++;
			}
		}
		if (owner && owner.bullets.length === gold.bullets.length) {
			const expectedBullets = sortedBullets(gold.bullets);
			if (sortedBullets(owner.bullets).every((bullet, i) => bullet === expectedBullets[i])) {
				metrics.rolesWithExactBullets++;
			}
		}
		for (const bullet of gold.bullets.map(normalize)) {
			if (owner?.bullets.some((text) => normalize(text) === bullet)) metrics.bulletsMatched++;
			if (
				actual.some(
					(role) =>
						byCompany(role) !== byCompany(gold) &&
						role.bullets.some((text) => normalize(text) === bullet)
				)
			) {
				metrics.bulletsAssignedElsewhere++;
			}
		}
	}
	return metrics;
}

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
		score(expected, [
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
	expect(score(expected, []).rolesMatched).toBe(0);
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
				const uploadScore = score(expected, parsed.experience);
				const structuralScore = score(expected, structural.roles ?? []);

				const bulletCount = expected.reduce((total, role) => total + role.bullets.length, 0);
				if (template.id === 'br-estrategico') expect(html.match(/<li>/g)).toHaveLength(bulletCount);

				const label = `${template.id} / ${kind}`;
				expect(normalize(parsed.identity.fullName), label).toBe(
					normalize(profile.identity.fullName)
				);
				// Verify every role's own exact fields. Manual tailoring can reorder bullets but
				// cannot turn unrelated sections into new roles or replace one bullet with another.
				const reportFields = ({ company, title, start, end, bullets }: Role) => ({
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
