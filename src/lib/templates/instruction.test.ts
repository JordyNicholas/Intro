import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { buildPrompt } from '$lib/ai/prompts';
import {
	INSTRUCTION_HEADINGS,
	MAX_INSTRUCTION_BODY_CHARS,
	guidanceFromInstruction,
	listInstructionKeys,
	parseInstructionMarkdown,
	resolveInstruction
} from '$lib/templates';

const TEMPLATES_ROOT = fileURLToPath(new URL('../../../templates/', import.meta.url));

function listInstructionFiles(): { kind: 'cv' | 'letter'; id: string; path: string }[] {
	const out: { kind: 'cv' | 'letter'; id: string; path: string }[] = [];
	for (const kind of ['cv', 'letter'] as const) {
		const kindDir = join(TEMPLATES_ROOT, kind);
		for (const id of readdirSync(kindDir)) {
			const path = join(kindDir, id, 'v1', 'INSTRUCTION.md');
			out.push({ kind, id, path });
		}
	}
	return out.sort((a, b) => `${a.kind}:${a.id}`.localeCompare(`${b.kind}:${b.id}`));
}

describe('template INSTRUCTION schema', () => {
	const files = listInstructionFiles();

	it('ships the first-batch contracts on disk', () => {
		expect(files.map((f) => `${f.kind}:${f.id}`)).toEqual([
			'cv:br-estrategico',
			'cv:europass',
			'cv:harvard-college',
			'cv:oxford-traditional',
			'cv:stanford-career',
			'cv:yale-ocs',
			'letter:br-formal',
			'letter:europass-motivation',
			'letter:harvard-mcs',
			'letter:oxford-traditional',
			'letter:stanford-career'
		]);
	});

	it('parses every file with locked headings, rules, and token cap', () => {
		expect(files.length).toBeGreaterThan(0);
		for (const file of files) {
			const raw = readFileSync(file.path, 'utf8');
			const parsed = parseInstructionMarkdown(raw);
			expect(parsed.frontmatter.id).toBe(file.id);
			expect(parsed.frontmatter.kind).toBe(file.kind);
			expect(parsed.frontmatter.version).toBe('v1');
			expect(parsed.rules.length).toBeGreaterThan(0);
			expect(parsed.body.length).toBeLessThanOrEqual(MAX_INSTRUCTION_BODY_CHARS);
			expect(parsed.body).not.toMatch(/ruby swift|john duncan|rswift@/i);
			const headings = [...parsed.body.matchAll(/^##\s+(.+)$/gm)].map((m) => m[1]!.trim());
			expect(headings).toEqual([...INSTRUCTION_HEADINGS]);
			if (file.kind === 'cv' && file.id === 'harvard-college') {
				expect(parsed.frontmatter.status).toBe('ready');
				expect(parsed.body).toMatch(/one-page/i);
			}
			if (file.id.includes('oxford') || file.id === 'yale-ocs') {
				expect(parsed.frontmatter.status).toBe('stub');
			}
		}
	});

	it('rejects contracts that skip a required heading', () => {
		expect(() =>
			parseInstructionMarkdown(`---
id: x
kind: cv
name: X
version: v1
lang: en
status: stub
source:
  name: n
  org: o
  url: https://example.com
  notes: n
---

## Voice / language
x

## CV layout & formatting
x

## Exemplars
x

## Rules
- y
`)
		).toThrow(/missing headings/i);
	});

	it('loads curated files through resolveInstruction (Vite glob)', () => {
		expect(listInstructionKeys()).toEqual(files.map((f) => `${f.kind}:${f.id}`));
		const harvard = resolveInstruction('cv', 'harvard-college');
		expect(harvard?.frontmatter.name).toBe('Harvard College');
		expect(harvard?.rules[0]).toMatch(/one-page/i);
		expect(resolveInstruction('cv', 'blank')).toBeNull();
		expect(resolveInstruction('letter', 'stanford-email')).toBeNull();
		expect(guidanceFromInstruction('cv', 'missing', ['fallback'])).toEqual(['fallback']);
		expect(guidanceFromInstruction('letter', 'br-formal')?.[0]).toMatch(/four paragraphs/i);
	});
});

describe('tailor prompts consume templateInstruction', () => {
	it('includes the Markdown contract on tailor_cv', () => {
		const instruction = resolveInstruction('cv', 'br-estrategico');
		expect(instruction).toBeTruthy();
		const built = buildPrompt('tailor_cv', {
			lang: 'pt' as const,
			templateId: 'br-estrategico',
			templateName: 'Currículo Estratégico (BR)',
			sectionOrder: ['summary', 'experience'] as const,
			templateGuidance: instruction!.rules,
			templateInstruction: instruction!.body,
			allowlist: ['PHP'],
			headerLines: ['Jane Doe'],
			draftSections: [{ id: 'summary' as const, heading: 'Resumo', body: 'PHP' }]
		});
		expect(built.messages[0]?.content).toMatch(/templateInstruction/i);
		const user = JSON.parse(built.messages[1]!.content) as {
			templateInstruction: string;
			templateGuidance: string[];
		};
		expect(user.templateInstruction).toMatch(/## Voice \/ language/);
		expect(user.templateGuidance[0]).toMatch(/Keep the summary short/i);
		expect(built.messages[0]?.content).toMatch(/jobSpec/i);
		expect((JSON.parse(built.messages[1]!.content) as { jobSpec: unknown }).jobSpec).toBeNull();
	});

	it('includes the Markdown contract on tailor_letter', () => {
		const instruction = resolveInstruction('letter', 'harvard-mcs');
		const built = buildPrompt('tailor_letter', {
			lang: 'en' as const,
			templateId: 'harvard-mcs',
			templateName: 'Harvard MCS',
			templateGuidance: instruction!.rules,
			templateInstruction: instruction!.body,
			length: 'standard' as const,
			slots: ['opening', 'proof'],
			targetParagraphs: { min: 3, max: 5 },
			allowlist: ['Acme'],
			draftParagraphs: ['I am writing to apply for Engineer at Acme.']
		});
		const user = JSON.parse(built.messages[1]!.content) as { templateInstruction: string | null };
		expect(user.templateInstruction).toMatch(/avoid flowery language/i);
	});

	it('passes templateInstruction on revise_in_place', () => {
		const instruction = resolveInstruction('cv', 'harvard-college');
		const built = buildPrompt('revise_in_place', {
			lang: 'en' as const,
			documentKind: 'cv' as const,
			selectedText: 'Built APIs at Acme.',
			allowlist: ['Acme'],
			templateGuidance: instruction!.rules,
			templateInstruction: instruction!.body
		});
		expect(built.messages[0]?.content).toMatch(/templateInstruction/i);
		const user = JSON.parse(built.messages[1]!.content) as { templateInstruction: string };
		expect(user.templateInstruction).toMatch(/## Rules/);
	});
});
