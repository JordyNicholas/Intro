import * as v from 'valibot';
import {
	INSTRUCTION_HEADINGS,
	InstructionFrontmatterSchema,
	type ParsedInstruction
} from './schema';

function stripQuotes(value: string): string {
	const t = value.trim();
	if (
		(t.startsWith('"') && t.endsWith('"') && t.length >= 2) ||
		(t.startsWith("'") && t.endsWith("'") && t.length >= 2)
	) {
		return t.slice(1, -1);
	}
	return t;
}

/**
 * Tiny YAML subset: top-level scalars plus one level of nested `key: value` maps.
 * Enough for the locked INSTRUCTION frontmatter — not a general YAML parser.
 */
export function parseFrontmatterYaml(yaml: string): Record<string, unknown> {
	const root: Record<string, unknown> = {};
	let nestedKey: string | null = null;
	let nested: Record<string, unknown> | null = null;

	for (const rawLine of yaml.split('\n')) {
		if (!rawLine.trim() || rawLine.trimStart().startsWith('#')) continue;
		const indent = rawLine.match(/^(\s*)/)?.[1]?.length ?? 0;
		const rest = rawLine.trim();
		const colon = rest.indexOf(':');
		if (colon < 1) continue;
		const key = rest.slice(0, colon).trim();
		const value = rest.slice(colon + 1).trim();

		if (indent === 0) {
			if (nestedKey && nested) root[nestedKey] = nested;
			nestedKey = null;
			nested = null;
			if (!value) {
				nestedKey = key;
				nested = {};
			} else {
				root[key] = stripQuotes(value);
			}
			continue;
		}
		if (nested && indent >= 2 && value) {
			nested[key] = stripQuotes(value);
		}
	}
	if (nestedKey && nested) root[nestedKey] = nested;
	return root;
}

export function extractRules(body: string): string[] {
	const lines = body.replace(/\r\n/g, '\n').split('\n');
	const start = lines.findIndex((l) => /^##\s+Rules\s*$/.test(l.trim()));
	if (start < 0) return [];
	const rules: string[] = [];
	for (let i = start + 1; i < lines.length; i++) {
		const line = lines[i]!;
		if (/^##\s+/.test(line.trim())) break;
		const bullet = line.match(/^\s*[-*]\s+(.+)$/);
		if (bullet) rules.push(bullet[1]!.trim());
	}
	return rules;
}

export function assertRequiredHeadings(body: string): string[] {
	const found: string[] = [];
	for (const line of body.replace(/\r\n/g, '\n').split('\n')) {
		const m = line.trim().match(/^##\s+(.+)$/);
		if (m) found.push(m[1]!.trim());
	}
	return found;
}

export function parseInstructionMarkdown(raw: string): ParsedInstruction {
	const trimmed = raw.replace(/^\uFEFF/, '');
	const match = trimmed.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
	if (!match) {
		throw new Error('INSTRUCTION.md must start with YAML frontmatter delimited by ---');
	}
	const data = parseFrontmatterYaml(match[1]!);
	const frontmatter = v.parse(InstructionFrontmatterSchema, data);
	const body = match[2]!.trim();
	const headings = assertRequiredHeadings(body);
	const missing = INSTRUCTION_HEADINGS.filter((h) => !headings.includes(h));
	if (missing.length) {
		throw new Error(`INSTRUCTION.md missing headings: ${missing.join(', ')}`);
	}
	if (headings.length !== INSTRUCTION_HEADINGS.length) {
		throw new Error(
			`INSTRUCTION.md must have exactly these H2s in order: ${INSTRUCTION_HEADINGS.join(' → ')}`
		);
	}
	for (let i = 0; i < INSTRUCTION_HEADINGS.length; i++) {
		if (headings[i] !== INSTRUCTION_HEADINGS[i]) {
			throw new Error(
				`INSTRUCTION.md heading order locked: expected "${INSTRUCTION_HEADINGS[i]}", got "${headings[i]}"`
			);
		}
	}
	return {
		frontmatter,
		body,
		rules: extractRules(body)
	};
}
