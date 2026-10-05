import { parseInstructionMarkdown } from './parse';
import type { ParsedInstruction } from './schema';

/**
 * Curated INSTRUCTION.md files (Vite inlines them as raw strings).
 * Path convention: templates/{cv|letter}/<id>/v1/INSTRUCTION.md
 */
const RAW_FILES = import.meta.glob('../../../templates/{cv,letter}/*/v1/INSTRUCTION.md', {
	query: '?raw',
	import: 'default',
	eager: true
}) as Record<string, string>;

const PATH_RE = /templates\/(cv|letter)\/([^/]+)\/v1\/INSTRUCTION\.md$/;

function catalogKey(kind: 'cv' | 'letter', id: string): string {
	return `${kind}:${id}`;
}

function buildCatalog(): Map<string, ParsedInstruction> {
	const map = new Map<string, ParsedInstruction>();
	for (const [path, raw] of Object.entries(RAW_FILES)) {
		const m = path.replace(/\\/g, '/').match(PATH_RE);
		if (!m) continue;
		const kind = m[1] as 'cv' | 'letter';
		const id = m[2]!;
		const parsed = parseInstructionMarkdown(raw);
		if (parsed.frontmatter.kind !== kind || parsed.frontmatter.id !== id) {
			throw new Error(
				`INSTRUCTION frontmatter mismatch at ${path}: expected ${kind}/${id}, got ${parsed.frontmatter.kind}/${parsed.frontmatter.id}`
			);
		}
		map.set(catalogKey(kind, id), parsed);
	}
	return map;
}

let catalog: Map<string, ParsedInstruction> | null = null;

function getCatalog(): Map<string, ParsedInstruction> {
	if (!catalog) catalog = buildCatalog();
	return catalog;
}

/** Load a curated Markdown contract, or null when none exists (blank / uploaded / unknown). */
export function resolveInstruction(
	kind: 'cv' | 'letter',
	id: string | undefined | null
): ParsedInstruction | null {
	if (!id) return null;
	return getCatalog().get(catalogKey(kind, id)) ?? null;
}

export function listInstructionKeys(): string[] {
	return [...getCatalog().keys()].sort();
}

/**
 * Rules bullets for tailor `templateGuidance`. Falls back to TS guidance when
 * the Markdown file is missing or has an empty ## Rules section.
 */
export function guidanceFromInstruction(
	kind: 'cv' | 'letter',
	id: string | undefined | null,
	fallback?: string[] | null
): string[] | undefined {
	const parsed = resolveInstruction(kind, id);
	if (parsed?.rules.length) return parsed.rules;
	return fallback ?? undefined;
}
