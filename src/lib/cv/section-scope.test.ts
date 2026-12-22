import { describe, expect, it, vi } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { groundedTailorCvPrompt } from '$lib/ai/prompts/grounded-tailor-cv';
import { tailorCvPrompt } from '$lib/ai/prompts/tailor_cv';
import { writingExamples, writingInput } from '$lib/eval/held-out/cv-writing-fixtures';
import recorded from '$lib/eval/held-out/cv-writing-live-recorded.json';
import { saveBlob } from '$lib/export/save-blob';
import { extractTextFromFile } from '$lib/profile/parse-document';
import { scopeCvSectionProposals } from './section-scope';
import { tailorCv } from './tailor';
import { downloadCvPdf, downloadCvDocx } from './export';
import type { CvDraftSection } from './build';
import { parseTailorCvLlm } from './tailor-schema';

vi.mock('$lib/export/save-blob', () => ({ saveBlob: vi.fn() }));

describe('grounded section scope', () => {
	it('advertises only canonical content and offered section IDs while v2 legacy stays compatible', () => {
		const grounded = groundedTailorCvPrompt('harvard-college', [
			'education',
			'skills',
			'experience'
		]);
		const properties = grounded.schema.properties as Record<string, unknown>;
		const sections = properties.sections as {
			maxItems: number;
			items: { properties: Record<string, unknown>; required: string[] };
		};
		expect(sections.maxItems).toBe(2);
		expect(sections.items.properties.id).toEqual({ type: 'string', enum: ['education', 'skills'] });
		expect(sections.items.properties).not.toHaveProperty('body');
		expect(sections.items.required).toContain('content');
		expect(tailorCvPrompt.version).toBe('2');
		expect(JSON.stringify(tailorCvPrompt.schema)).toContain('"body"');
		expect(
			parseTailorCvLlm({ headerLines: ['Alex Example'], sections: [{ id: 'skills', body: 'SQL' }] })
		).toMatchObject({
			ok: true,
			value: { sections: [{ id: 'skills', content: 'SQL' }] }
		});
	});
	it('accepts only literal fitted skill selections; preserves levels and indivisible records', () => {
		const draft: CvDraftSection[] = [
			{ id: 'education', heading: 'Education', body: 'Engineering · Example College\n2024' },
			{
				id: 'leadership',
				heading: 'Leadership',
				body: 'Coordinator · Studio Alpha\n2023\n- Led 9 workshops.'
			},
			{ id: 'skills', heading: 'Skills', body: 'TypeScript (Advanced)\nSQL\nEnglish (C1)' },
			{ id: 'languages', heading: 'Languages', body: 'English (C1)' },
			{ id: 'links', heading: 'Links', body: 'Portfolio — https://example.com' },
			{ id: 'experience', heading: 'Experience', body: 'Built REST APIs.' }
		];
		const proposed = (id: string, content: string) => ({
			id,
			content,
			title: 'UNTRUSTED TITLE',
			claims: []
		});
		const accepted = scopeCvSectionProposals(
			draft,
			[proposed('skills', 'English (C1)\nSQL'), proposed('education', draft[0]!.body)],
			['English (C1)']
		);
		expect(accepted.accepted.map(({ id, content }) => ({ id, content }))).toEqual([
			{ id: 'skills', content: 'English (C1)\nSQL' },
			{ id: 'education', content: draft[0]!.body }
		]);
		expect(accepted.accepted[0]!.title).toBe('Skills');
		const rejected = scopeCvSectionProposals(
			draft,
			[
				proposed('education', 'Built REST APIs.'),
				proposed('leadership', 'Led 9 workshops at another employer.'),
				proposed('skills', 'TypeScript (Advanced)'),
				proposed('languages', 'English (C2)'),
				proposed('links', 'Portfolio — https://example.net'),
				proposed('experience', 'Built REST APIs.'),
				proposed('experience2', 'Built REST APIs.'),
				proposed('summary', 'Built REST APIs.')
			],
			['English (C1)']
		);
		expect(rejected.accepted).toEqual([]);
		expect(rejected.warnings).toHaveLength(6);
		const duplicate = scopeCvSectionProposals(draft, [
			proposed('skills', 'SQL'),
			proposed('skills', 'TypeScript (Advanced)')
		]);
		expect(duplicate.accepted).toEqual([]);
		expect(duplicate.warnings).toHaveLength(1);
	});

	for (const row of recorded.rows.filter(({ mode }) => mode !== 'manual')) {
		it(`protects source placement in actual recorded ${row.example} ${row.mode} response`, async () => {
			const example = writingExamples.find(({ templateId }) => templateId === row.example)!;
			const input = await writingInput(example);
			const result = await tailorCv(input, {
				id: 'live-recorded',
				async completeJson<T>() {
					return row.requests[0]!.raw as T;
				}
			});
			expect(result.sections.map(({ id }) => id)).toEqual(['education', 'experience', 'skills']);
			expect(result.sections.find(({ id }) => id === 'education')?.content).toContain(
				example.degree
			);
			expect(result.sections.find(({ id }) => id === 'skills')?.content).toBe('TypeScript\nSQL');
			expect(result.status.warnings.some(({ kind }) => kind === 'unsupported_claim')).toBe(true);
			if (row.mode === 'unguided') expect(result.via).toBe('deterministic');
			vi.mocked(saveBlob).mockClear();
			await downloadCvPdf({ html: result.html, filename: 'cv.pdf' });
			await downloadCvDocx({ html: result.html, filename: 'cv.docx' });
			expect(vi.mocked(saveBlob).mock.calls).toHaveLength(2);
			for (const [blob, name] of vi.mocked(saveBlob).mock.calls) {
				const bytes = new Uint8Array(await blob.arrayBuffer());
				if (name.endsWith('.pdf'))
					expect((await PDFDocument.load(bytes)).getPageCount()).toBeLessThanOrEqual(2);
				const { text } = await extractTextFromFile(bytes, name);
				const normalized = text.replace(/\s+/g, ' ');
				expect(normalized).toContain(example.degree);
				expect(normalized).toMatch(/TypeScript\s*[·•]?\s*SQL/);
				expect(normalized).not.toMatch(/Kubernetes|experience2/i);
				for (const bullet of example.bullets) expect(normalized.split(bullet)).toHaveLength(2);
				expect(normalized.indexOf(example.titles[0]!)).toBeLessThan(
					normalized.indexOf(example.bullets[0]!)
				);
				expect(normalized.indexOf(example.bullets[0]!)).toBeLessThan(
					normalized.indexOf(example.titles[1]!)
				);
				expect(normalized.indexOf(example.titles[1]!)).toBeLessThan(
					normalized.indexOf(example.bullets[1]!)
				);
			}
		});
	}
	it('applies an exact skill reorder and preserves the other sections', async () => {
		const input = await writingInput(writingExamples[0]!);
		const result = await tailorCv(input, {
			id: 'valid-skill-selection',
			async completeJson<T>() {
				return {
					headerLines: ['Alex Example'],
					sections: [{ id: 'skills', content: 'SQL\nTypeScript' }]
				} as T;
			}
		});
		expect(result.via).toBe('llm');
		expect(result.sections.find(({ id }) => id === 'skills')?.content).toBe('SQL\nTypeScript');
		expect(result.sections.find(({ id }) => id === 'education')?.content).toContain('Engineering');
		expect(result.sections.find(({ id }) => id === 'experience')?.content).toContain(
			'Automated TypeScript'
		);
	});
	it('preserves an omitted supported requirement in the fitted skill list', async () => {
		const input = await writingInput(writingExamples[0]!);
		const result = await tailorCv(input, {
			id: 'incomplete-skill-selection',
			async completeJson<T>() {
				return { headerLines: ['Alex Example'], sections: [{ id: 'skills', content: 'SQL' }] } as T;
			}
		});
		expect(result.via).toBe('deterministic');
		expect(result.sections.find(({ id }) => id === 'skills')?.content).toBe('TypeScript\nSQL');
		expect(result.status.warnings).toContainEqual(
			expect.objectContaining({ kind: 'unsupported_claim', sectionId: 'skills' })
		);
	});
});
