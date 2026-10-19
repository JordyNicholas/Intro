import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(import.meta.dirname, '../../..');

/** Pontuação que o GitHub remove no slug (github-slugger). Acentos ficam. */
const GITHUB_PUNCT = /[\u2000-\u206F\u2E00-\u2E7F\\'!"#$%&()*+,./:;<=>?@[\]^`{|}~]/g;

export function githubHeadingSlug(text: string): string {
	return text.toLowerCase().replace(GITHUB_PUNCT, '').replace(/\s/g, '-');
}

function headingPlain(raw: string): string {
	let text = raw.trim().replace(/\s+#+\s*$/, '');
	text = text.replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1');
	text = text.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
	text = text.replace(/\[([^\]]+)\]\[[^\]]*\]/g, '$1');
	text = text.replace(/`([^`]+)`/g, '$1');
	text = text.replace(/\*\*([^*]+)\*\*/g, '$1');
	text = text.replace(/\*([^*]+)\*/g, '$1');
	text = text.replace(/<\/?[^>]+>/g, '');
	return text.trim();
}

function blankFencedBlocks(src: string): string {
	return src.replace(/^( {0,3})(`{3,}|~{3,})[^\n]*\n[\s\S]*?^\1\2[^\n]*$/gm, (block) =>
		block.replace(/[^\n]/g, ' ')
	);
}

function blankInlineCode(src: string): string {
	return src.replace(/`[^`\n]+`/g, (span) => ' '.repeat(span.length));
}

function blankHtmlComments(src: string): string {
	return src.replace(/<!--[\s\S]*?-->/g, (block) => block.replace(/[^\n]/g, ' '));
}

function forScan(src: string): string {
	return blankInlineCode(blankFencedBlocks(blankHtmlComments(src)));
}

export function headingAnchors(markdown: string): Set<string> {
	const blanked = forScan(markdown);
	const headings: string[] = [];
	for (const match of blanked.matchAll(/^ {0,3}#{1,6}\s+(.+)$/gm)) {
		headings.push(headingPlain(match[1]));
	}
	for (const match of blanked.matchAll(/^ {0,3}(.+)\n {0,3}(=+|-+)\s*$/gm)) {
		headings.push(headingPlain(match[1]));
	}
	const seen = new Map<string, number>();
	const slugs = new Set<string>();
	for (const heading of headings) {
		const base = githubHeadingSlug(heading);
		if (!base) continue;
		const n = seen.get(base) ?? 0;
		const slug = n === 0 ? base : `${base}-${n}`;
		seen.set(base, n + 1);
		slugs.add(slug);
	}
	return slugs;
}

function decodeDest(raw: string): { path: string; hash: string } {
	let dest = raw.trim();
	if (dest.startsWith('<') && dest.endsWith('>')) dest = dest.slice(1, -1).trim();
	const hashIdx = dest.indexOf('#');
	const queryIdx = dest.indexOf('?');
	let path = dest;
	let hash = '';
	if (hashIdx >= 0) {
		path = dest.slice(0, hashIdx);
		hash = dest.slice(hashIdx + 1);
		const q = hash.indexOf('?');
		if (q >= 0) hash = hash.slice(0, q);
	} else if (queryIdx >= 0) {
		path = dest.slice(0, queryIdx);
	}
	return { path, hash };
}

function isExternal(dest: string): boolean {
	return /^(https?:|mailto:)/i.test(dest.trim());
}

type FoundLink = { dest: string; kind: 'inline' | 'ref'; ref?: string };

function referenceDefs(blanked: string): Map<string, string> {
	const defs = new Map<string, string>();
	for (const match of blanked.matchAll(/^ {0,3}\[([^\]]+)\]:\s+(\S+)/gm)) {
		defs.set(match[1].trim().toLowerCase(), match[2].trim());
	}
	return defs;
}

function collectLinks(blanked: string): FoundLink[] {
	const links: FoundLink[] = [];
	const inline = /!?\[([^\]]*)\]\(\s*(<[^>\n]+>|[^)\s]+)(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)/g;
	for (const match of blanked.matchAll(inline)) {
		links.push({ dest: match[2].trim(), kind: 'inline' });
	}
	const refs = /!?\[([^\]]+)\]\[([^\]]*)\]/g;
	for (const match of blanked.matchAll(refs)) {
		const label = (match[2] || match[1]).trim();
		links.push({ dest: '', kind: 'ref', ref: label });
	}
	return links;
}

function repoPath(file: string): string {
	return relative(root, file).replaceAll('\\', '/');
}

export function collectDocFiles(): string[] {
	const out: string[] = [];
	function walk(dir: string) {
		for (const entry of readdirSync(dir, { withFileTypes: true })) {
			if (entry.name === 'node_modules' || entry.name === '.git') continue;
			const path = join(dir, entry.name);
			if (entry.isDirectory()) walk(path);
			else if (extname(entry.name) === '.md') out.push(path);
		}
	}
	walk(join(root, 'docs'));
	out.push(join(root, 'AGENTS.md'));
	return out;
}

const headingCache = new Map<string, Set<string>>();

function anchorsInFile(abs: string): Set<string> {
	const cached = headingCache.get(abs);
	if (cached) return cached;
	const slugs = headingAnchors(readFileSync(abs, 'utf8'));
	headingCache.set(abs, slugs);
	return slugs;
}

export function docLinkIssues(source: string, file: string): string[] {
	const rel = file.includes('/') || file.endsWith('.md') ? repoPath(resolve(root, file)) : file;
	const fromDir = dirname(resolve(root, rel));
	const blanked = forScan(source);
	const defs = referenceDefs(blanked);
	const localAnchors = headingAnchors(source);
	const failures: string[] = [];

	for (const link of collectLinks(blanked)) {
		let dest = link.dest;
		if (link.kind === 'ref') {
			const key = (link.ref ?? '').toLowerCase();
			const defined = defs.get(key);
			if (defined === undefined) {
				failures.push(`${rel}: referência indefinida [${link.ref}]`);
				continue;
			}
			dest = defined;
		}
		if (!dest || isExternal(dest)) continue;
		const { path, hash } = decodeDest(dest);
		if (path) {
			const target = resolve(fromDir, path);
			if (!existsSync(target)) {
				failures.push(`${rel}: arquivo inexistente ${path}`);
				continue;
			}
			if (hash) {
				const slugs = anchorsInFile(target);
				if (!slugs.has(hash)) {
					failures.push(`${rel}: âncora inexistente ${path}#${hash}`);
				}
			}
			continue;
		}
		if (hash && !localAnchors.has(hash)) {
			failures.push(`${rel}: âncora local inexistente #${hash}`);
		}
	}
	return failures;
}

describe('links relativos dos docs', () => {
	it('slug GitHub: minúsculas, pontuação fora, acentos e duplicados', () => {
		expect(githubHeadingSlug('Resultado do spike U-F0-2')).toBe('resultado-do-spike-u-f0-2');
		expect(githubHeadingSlug('Verificações neste checkout')).toBe('verificações-neste-checkout');
		const slugs = headingAnchors('# Foo\n\n# Foo\n\n# Foo\n');
		expect([...slugs]).toEqual(['foo', 'foo-1', 'foo-2']);
	});

	it('ADR 003 tem #resultado-do-spike-u-f0-2', () => {
		const adr = readFileSync(join(root, 'docs/decisions/003-material-3-padrao.md'), 'utf8');
		expect(headingAnchors(adr).has('resultado-do-spike-u-f0-2')).toBe(true);
		expect(docLinkIssues(adr, 'docs/decisions/003-material-3-padrao.md')).toEqual([]);
	});

	it('varre docs/**/*.md e AGENTS.md; links e âncoras existem', () => {
		headingCache.clear();
		const files = collectDocFiles();
		expect(files.some((file) => repoPath(file) === 'AGENTS.md')).toBe(true);
		expect(files.some((file) => repoPath(file).startsWith('docs/'))).toBe(true);
		const failures = files.flatMap((file) => docLinkIssues(readFileSync(file, 'utf8'), file));
		expect(failures, failures.join('\n')).toEqual([]);
	});

	it('falha arquivo inexistente; âncora local; âncora noutro arquivo; ref indefinida', () => {
		expect(docLinkIssues('[x](./nao-existe.md)\n', 'docs/HOWTO.md').join('\n')).toContain(
			'arquivo inexistente'
		);
		expect(
			docLinkIssues('# Existe\n\n[x](#ancora-local-inexistente)\n', 'docs/HOWTO.md').join('\n')
		).toContain('âncora local inexistente');
		expect(
			docLinkIssues('[x](./README.md#ancora-inexistente)\n', 'docs/HOWTO.md').join('\n')
		).toContain('âncora inexistente');
		expect(docLinkIssues('[txt][x]\n', 'docs/HOWTO.md').join('\n')).toContain(
			'referência indefinida'
		);
	});

	it('ignora http(s)/mailto e links dentro de blocos de código', () => {
		const src =
			'# Ok\n\n[web](https://example.com/missing)\n[mail](mailto:dev@example.com)\n\n' +
			'```md\n[x](./nao-existe.md)\n```\n\n`[y](./tampouco.md)`\n';
		expect(docLinkIssues(src, 'docs/HOWTO.md')).toEqual([]);
	});

	it('aceita referência definida e âncora local existente', () => {
		const src =
			'# Resultado do spike U-F0-2\n\n[ver](#resultado-do-spike-u-f0-2)\n\n' +
			'[txt][readme]\n\n[readme]: ./README.md\n';
		expect(docLinkIssues(src, 'docs/HOWTO.md')).toEqual([]);
	});
});
