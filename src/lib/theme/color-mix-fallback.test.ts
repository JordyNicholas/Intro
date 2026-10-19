import { readdirSync, readFileSync } from 'node:fs';
import { extname, join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

function mixSrgbHex(fgHex: string, percentFg: number, bgHex: string): string {
	const parse = (hex: string) => ({
		r: Number.parseInt(hex.slice(1, 3), 16),
		g: Number.parseInt(hex.slice(3, 5), 16),
		b: Number.parseInt(hex.slice(5, 7), 16)
	});
	const fg = parse(fgHex);
	const bg = parse(bgHex);
	const p = percentFg / 100;
	const ch = (a: number, b: number) => Math.round(a * p + b * (1 - p));
	const toHex = (n: number) => n.toString(16).padStart(2, '0');
	return `#${toHex(ch(fg.r, bg.r))}${toHex(ch(fg.g, bg.g))}${toHex(ch(fg.b, bg.b))}`;
}

const root = resolve(import.meta.dirname, '../../..');

const SCAN_EXTENSIONS = new Set(['.svelte', '.css']);

function repoPath(file: string): string {
	return relative(root, file).replaceAll('\\', '/');
}

function collectFiles(): string[] {
	const out: string[] = [];
	function walk(dir: string) {
		for (const entry of readdirSync(dir, { withFileTypes: true })) {
			if (entry.name === 'node_modules' || entry.name === '.git') continue;
			const path = join(dir, entry.name);
			if (entry.isDirectory()) walk(path);
			else if (SCAN_EXTENSIONS.has(extname(entry.name))) out.push(path);
		}
	}
	walk(join(root, 'src'));
	out.push(join(root, 'uno.config.ts'));
	return out;
}

function blankComments(src: string): string {
	let out = '';
	let i = 0;
	while (i < src.length) {
		if (src.startsWith('/*', i)) {
			const end = src.indexOf('*/', i + 2);
			const block = src.slice(i, end < 0 ? src.length : end + 2);
			out += block.replace(/[^\n]/g, ' ');
			i += block.length;
			continue;
		}
		if (src.startsWith('//', i)) {
			const nl = src.indexOf('\n', i);
			const block = src.slice(i, nl < 0 ? src.length : nl);
			out += ' '.repeat(block.length);
			i += block.length;
			continue;
		}
		out += src[i];
		i += 1;
	}
	return out;
}

function styleChunks(src: string, rel: string): string[] {
	if (rel.endsWith('.svelte')) {
		const chunks: string[] = [];
		const lower = src.toLowerCase();
		let from = 0;
		while (from < src.length) {
			const open = lower.indexOf('<style', from);
			if (open < 0) break;
			const tagEnd = src.indexOf('>', open);
			const close = lower.indexOf('</style>', tagEnd < 0 ? open : tagEnd);
			if (close < 0) {
				chunks.push(src.slice(tagEnd + 1));
				break;
			}
			chunks.push(src.slice(tagEnd + 1, close));
			from = close + 8;
		}
		return chunks;
	}
	return [src];
}

function declarationStart(blanked: string, index: number): number {
	let depth = 0;
	for (let i = index - 1; i >= 0; i--) {
		const ch = blanked[i];
		if (ch === ')') depth += 1;
		else if (ch === '(') depth = Math.max(0, depth - 1);
		else if (depth === 0 && (ch === ';' || ch === '{' || ch === '}')) return i + 1;
	}
	return 0;
}

function declarationProperty(blanked: string, index: number): string | null {
	const head = blanked.slice(declarationStart(blanked, index), index);
	const match = head.match(/(-{0,2}[a-zA-Z_][a-zA-Z0-9_-]*)\s*:/);
	return match ? match[1] : null;
}

function previousSameProperty(
	blanked: string,
	index: number,
	prop: string
): { value: string } | null {
	const ruleStart = blanked.lastIndexOf('{', index);
	if (ruleStart < 0) return null;
	const declStart = declarationStart(blanked, index);
	const slice = blanked.slice(ruleStart + 1, declStart);
	const escaped = prop.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	const re = new RegExp(`(?:^|[;\\s])(${escaped})\\s*:`, 'gi');
	let last: RegExpExecArray | null = null;
	let match: RegExpExecArray | null;
	while ((match = re.exec(slice))) last = match;
	if (!last) return null;
	const valueStart = ruleStart + 1 + last.index + last[0].length;
	return { value: blanked.slice(valueStart, declStart) };
}

export function colorMixWithoutFallback(source: string, file: string): string[] {
	const rel = file.includes('/') ? repoPath(file) : file;
	const failures: string[] = [];
	for (const chunk of styleChunks(source, rel)) {
		const blanked = blankComments(chunk);
		const re = /color-mix\s*\(/gi;
		let match: RegExpExecArray | null;
		while ((match = re.exec(blanked))) {
			const prop = declarationProperty(blanked, match.index);
			const line = blanked.slice(0, match.index).split('\n').length;
			if (!prop) {
				failures.push(`${rel}:${line}: color-mix() sem propriedade CSS`);
				continue;
			}
			const prev = previousSameProperty(blanked, match.index, prop);
			if (!prev) {
				failures.push(
					`${rel}:${line}: \`${prop}\` usa color-mix() sem fallback na declaração anterior ` +
						`(Safari 16.0). Declare \`${prop}: <hex|var>\` imediatamente antes.`
				);
				continue;
			}
			if (/color-mix\s*\(/i.test(prev.value)) {
				failures.push(
					`${rel}:${line}: fallback de \`${prop}\` ainda contém color-mix() (Safari 16.0).`
				);
			}
		}
	}
	return failures;
}

describe('color-mix fallback Safari 16.0', () => {
	it('toda color-mix() em CSS/.svelte/uno.config tem fallback na declaração anterior', () => {
		const files = collectFiles();
		expect(files.some((file) => repoPath(file).endsWith('uno.config.ts'))).toBe(true);
		const failures = files.flatMap((file) =>
			colorMixWithoutFallback(readFileSync(file, 'utf8'), file)
		);
		expect(failures, failures.join('\n')).toEqual([]);
	});

	it('washes do gerador são hex sRGB (mistura equivalente, sem color-mix)', () => {
		expect(mixSrgbHex('#8b2e2e', 9, '#faf7f1')).toBe('#f0e5df');
		expect(mixSrgbHex('#6e4b2a', 12, '#faf7f1')).toBe('#e9e2d9');
		expect(mixSrgbHex('#1e4d6b', 12, '#faf7f1')).toBe('#e0e3e1');
		const css = readFileSync(join(root, 'src/lib/theme/m3-tokens.generated.css'), 'utf8');
		expect(css).toMatch(/--intro-paper-danger-wash:\s*#f0e5df/);
		expect(css).toMatch(/--intro-paper-caution-wash:\s*#e9e2d9/);
		expect(css).toMatch(/--intro-paper-ok-wash:\s*#e0e3e1/);
		expect(css).not.toMatch(/--intro-paper-\w+-wash:\s*color-mix/);
	});

	it('falha sem fallback; passa com hex/var na declaração anterior', () => {
		const missing = colorMixWithoutFallback(
			`.x { background: color-mix(in srgb, red 10%, white); }\n`,
			'src/app.css'
		);
		expect(missing.join('\n')).toContain('sem fallback');
		const ok = colorMixWithoutFallback(
			`.x { background: #fff; background: color-mix(in srgb, red 10%, white); }\n`,
			'src/app.css'
		);
		expect(ok).toEqual([]);
	});
});
