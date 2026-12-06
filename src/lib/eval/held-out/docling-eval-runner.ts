import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as v from 'valibot';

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

export type DoclingBlock = v.InferOutput<typeof blockSchema>;
export const doclingPython = process.env.INTRO_DOCLING_PYTHON;
export const doclingAssets = process.env.INTRO_DOCLING_ARTIFACTS;

export function readDoclingFixtures(paths: string[], ocr: boolean) {
	const script = fileURLToPath(
		new URL('../../../../scripts/eval/docling-reader.py', import.meta.url)
	);
	const result = spawnSync(
		doclingPython!,
		[script, '--artifacts', doclingAssets!, ...(ocr ? ['--ocr'] : []), ...paths],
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
