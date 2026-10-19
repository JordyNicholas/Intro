import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(import.meta.dirname, '../../..');

/** Docs tocados nesta linha (AGENTS, branding, ADR 003) e o companion de tokens. */
const DOCS = [
	'AGENTS.md',
	'docs/reference/branding.md',
	'docs/decisions/003-material-3-padrao.md',
	'docs/reference/m3-tokens.md'
] as const;

function relativeTargets(markdown: string): string[] {
	const out: string[] = [];
	for (const match of markdown.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
		let href = match[1].trim();
		if (!href || /^(https?:|mailto:|#)/i.test(href)) continue;
		href = href.split('#')[0]?.split('?')[0] ?? '';
		if (!href) continue;
		out.push(href);
	}
	return out;
}

describe('links relativos dos docs M3', () => {
	it('apontam para arquivos existentes', () => {
		const missing: string[] = [];
		for (const rel of DOCS) {
			const file = join(root, rel);
			expect(existsSync(file), rel).toBe(true);
			const src = readFileSync(file, 'utf8');
			for (const href of relativeTargets(src)) {
				const target = resolve(dirname(file), href);
				if (!existsSync(target)) missing.push(`${rel} → ${href}`);
			}
		}
		expect(missing, missing.join('\n')).toEqual([]);
	});
});
