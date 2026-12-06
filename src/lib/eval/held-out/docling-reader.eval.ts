import { spawnSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as v from 'valibot';
import { expect, it } from 'vitest';
import { extractTextFromFile } from '$lib/profile/parse-document';
import { structureUploadedProfile } from '$lib/profile/structure-upload';
import { foldLower } from '$lib/text/fold';
import { AI_ENGINEERING_FIXTURE_VERSION, platformCase } from './ai-engineering-fixtures';
import { attribution, scanPdf, textDocx, textPdf } from './ai-engineering-reader-fixtures';

const blockSchema = v.object({
	id: v.string(),
	parentId: v.nullable(v.string()),
	level: v.number(),
	kind: v.string(),
	text: v.string(),
	anchors: v.array(
		v.object({
			page: v.number(),
			box: v.object({
				l: v.number(),
				t: v.number(),
				r: v.number(),
				b: v.number(),
				coord_origin: v.string()
			})
		})
	)
});

const outputSchema = v.array(
	v.object({
		file: v.string(),
		status: v.literal('success'),
		firstMs: v.number(),
		processFirstMs: v.nullable(v.number()),
		warmMs: v.tuple([v.number(), v.number(), v.number()]),
		blocks: v.array(blockSchema)
	})
);

type Block = v.InferOutput<typeof blockSchema>;
const python = process.env.INTRO_DOCLING_PYTHON;
const assets = process.env.INTRO_DOCLING_ARTIFACTS;

function readerRun(paths: string[], ocr: boolean) {
	const script = fileURLToPath(
		new URL('../../../../scripts/eval/docling-reader.py', import.meta.url)
	);
	const result = spawnSync(
		python!,
		[script, '--artifacts', assets!, ...(ocr ? ['--ocr'] : []), ...paths],
		{
			encoding: 'utf8',
			timeout: 120_000,
			maxBuffer: 2 * 1024 * 1024,
			windowsHide: true
		}
	);
	if (result.error) throw result.error;
	if (result.status !== 0)
		throw new Error(`Docling benchmark exited ${result.status}: ${result.stderr.trim()}`);
	return v.parse(outputSchema, JSON.parse(result.stdout));
}

function mapperResult(text: string, filename: string, source: 'cv' | 'linkedin', scan: boolean) {
	if (!text.trim()) return { outcome: 'empty_text' };
	const kind = filename.endsWith('.docx') ? 'docx' : 'pdf';
	const { parser, profile } = structureUploadedProfile(text, { filename, kind, source });
	const role = platformCase.roles[0];
	const found = profile.experience.find(({ title }) => title === role.title);
	return {
		outcome: 'mapped',
		parser,
		identity: profile.identity.fullName === 'Luisa Exemplo',
		...(scan
			? {
					fields: {
						employer: found?.company === role.employer,
						dates: found?.start === role.start && found.end === role.end,
						achievement: found?.bullets.includes(role.achievement) ?? false
					}
				}
			: { fields: attribution(profile, platformCase[source].earlierStart) }),
		...(source === 'cv' && !scan
			? {
					cvOrder:
						JSON.stringify(profile.rawSources[0]?.cvSectionOrder) ===
						JSON.stringify(platformCase.cv.headers)
				}
			: {})
	};
}

function evidenceRead(blocks: Block[], probes: Record<string, string>) {
	return Object.fromEntries(
		Object.entries(probes).map(([label, quote]) => {
			const target = foldLower(quote);
			const match = blocks.find(({ text }) => foldLower(text).includes(target));
			return [
				label,
				{
					found: Boolean(match),
					pageAnchor: match?.anchors.some(({ page }) => page > 0) ?? false
				}
			];
		})
	);
}

it.skipIf(!python && !assets)(
	'compares Docling and the current reader without changing the mapper',
	async () => {
		if (!python || !assets)
			throw new Error('Set both INTRO_DOCLING_PYTHON and INTRO_DOCLING_ARTIFACTS');
		const root = await mkdtemp(join(tmpdir(), 'intro-docling-eval-'));
		try {
			const fixtures = [
				{ file: 'base-cv.pdf', source: 'cv', bytes: await textPdf(platformCase.cv.lines) },
				{
					file: 'two-column-cv.pdf',
					source: 'cv',
					bytes: await textPdf(platformCase.cv.lines, true)
				},
				{ file: 'base-cv.docx', source: 'cv', bytes: await textDocx() },
				{
					file: 'linkedin.pdf',
					source: 'linkedin',
					bytes: await textPdf(platformCase.linkedin.lines)
				},
				{ file: 'scan-only.pdf', source: 'cv', bytes: await scanPdf() }
			] as const;
			await Promise.all(fixtures.map(({ file, bytes }) => writeFile(join(root, file), bytes)));
			const regular = readerRun(
				fixtures.slice(0, -1).map(({ file }) => join(root, file)),
				false
			);
			const scan = readerRun([join(root, 'scan-only.pdf')], true);
			const candidate = [...regular, ...scan];
			expect(candidate.map(({ file }) => file)).toEqual(fixtures.map(({ file }) => file));
			for (const [i, { file, bytes, source }] of fixtures.entries()) {
				const row = candidate[i]!;
				const scanOnly = file === 'scan-only.pdf';
				const start = performance.now();
				const legacy = await extractTextFromFile(new Uint8Array(bytes), file);
				const legacyFirstMs = Number((performance.now() - start).toFixed(2));
				const legacyWarmMs: number[] = [];
				for (let run = 0; run < 3; run++) {
					const sampleStart = performance.now();
					await extractTextFromFile(new Uint8Array(bytes), file);
					legacyWarmMs.push(Number((performance.now() - sampleStart).toFixed(2)));
				}
				const role = platformCase.roles[0];
				const probes = {
					employer: role.employer,
					title: role.title,
					start: role.start,
					end: role.end,
					achievement: role.achievement,
					...(scanOnly
						? {}
						: {
								earlierStart: platformCase[source].earlierStart,
								certificate: platformCase.certification.name
							})
				};
				expect(row.blocks.length).toBeGreaterThan(0);
				expect(new Set(row.blocks.map(({ id }) => id)).size).toBe(row.blocks.length);
				if (file.endsWith('.pdf'))
					expect(row.blocks.some(({ anchors }) => anchors.length)).toBe(true);
				if (file.endsWith('.docx'))
					expect(row.blocks.some(({ kind }) => kind === 'section_header')).toBe(true);
				// Keep this deliberately lossy projection separate from the structured result.
				// It answers whether replacing extraction alone fixes the existing mapper.
				const projected = row.blocks.map(({ text }) => text).join('\n');
				process.stdout.write(
					`${JSON.stringify({
						eval: 'docling-reader-comparison',
						fixtureVersion: AI_ENGINEERING_FIXTURE_VERSION,
						file,
						firstMs: row.firstMs,
						processFirstMs: row.processFirstMs,
						warmMs: row.warmMs,
						blocks: row.blocks.length,
						anchoredBlocks: row.blocks.filter(({ anchors }) => anchors.length).length,
						legacyFirstMs,
						legacyWarmMs,
						legacy: mapperResult(legacy.text, file, source, scanOnly),
						doclingProjection: mapperResult(projected, file, source, scanOnly),
						doclingProbes: evidenceRead(row.blocks, probes)
					})}\n`
				);
			}
		} finally {
			await rm(root, { recursive: true, force: true });
		}
	},
	260_000
);
