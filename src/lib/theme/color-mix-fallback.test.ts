import { readdirSync, readFileSync } from 'node:fs';
import { extname, join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { mixSrgbHex } from '../../../scripts/mix-srgb.mjs';

const root = resolve(import.meta.dirname, '../../..');

const SCAN_EXTENSIONS = new Set(['.svelte', '.css', '.ts']);

function repoPath(file: string): string {
	return relative(root, file).replaceAll('\\', '/');
}

function isTestFile(rel: string): boolean {
	return /\.(test|spec)\.ts$/.test(rel);
}

export function collectColorMixScanFiles(): string[] {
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
	return out.filter((file) => !isTestFile(repoPath(file)));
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
		if (src.startsWith('<!--', i)) {
			const end = src.indexOf('-->', i + 4);
			const block = src.slice(i, end < 0 ? src.length : end + 3);
			out += block.replace(/[^\n]/g, ' ');
			i += block.length;
			continue;
		}
		out += src[i];
		i += 1;
	}
	return out;
}

function findOpenBraceAtParen0(src: string, from: number): number {
	let parens = 0;
	for (let i = from; i < src.length; i++) {
		const ch = src[i];
		if (ch === '(') parens += 1;
		else if (ch === ')') parens = Math.max(0, parens - 1);
		else if (ch === '{' && parens === 0) return i;
		else if (ch === '}' && parens === 0) return -1;
	}
	return -1;
}

function findMatchingBrace(src: string, open: number): number {
	let depth = 0;
	for (let i = open; i < src.length; i++) {
		if (src[i] === '{') depth += 1;
		else if (src[i] === '}') {
			depth -= 1;
			if (depth === 0) return i;
		}
	}
	return src.length;
}

type SupportsBlock = {
	condStart: number;
	condEnd: number;
	bodyStart: number;
	bodyEnd: number;
	testsColorMix: boolean;
	negatesColorMix: boolean;
};

function supportsNotColorMix(condition: string): boolean {
	if (!/color-mix\s*\(/i.test(condition)) return false;
	const trimmed = condition.trim();
	if (/^not\b/i.test(trimmed)) return true;
	return /\bnot\s*\([^)]*color-mix\s*\(/i.test(trimmed);
}

function supportsBlocks(blanked: string): SupportsBlock[] {
	const blocks: SupportsBlock[] = [];
	const re = /@supports\b/gi;
	let match: RegExpExecArray | null;
	while ((match = re.exec(blanked))) {
		const keywordEnd = match.index + match[0].length;
		const open = findOpenBraceAtParen0(blanked, keywordEnd);
		if (open < 0) continue;
		const close = findMatchingBrace(blanked, open);
		const condition = blanked.slice(keywordEnd, open);
		const negatesColorMix = supportsNotColorMix(condition);
		blocks.push({
			condStart: keywordEnd,
			condEnd: open,
			bodyStart: open,
			bodyEnd: close,
			testsColorMix: /color-mix\s*\(/i.test(condition) && !negatesColorMix,
			negatesColorMix
		});
	}
	return blocks;
}

function inSupportsCondition(blocks: SupportsBlock[], index: number): boolean {
	return blocks.some((block) => index >= block.condStart && index < block.condEnd);
}

function inColorMixSupportsBody(blocks: SupportsBlock[], index: number): boolean {
	return blocks.some(
		(block) => block.testsColorMix && index > block.bodyStart && index < block.bodyEnd
	);
}

function inNegatedColorMixSupportsBody(blocks: SupportsBlock[], index: number): boolean {
	return blocks.some(
		(block) => block.negatesColorMix && index > block.bodyStart && index < block.bodyEnd
	);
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

function immediatelyPreviousDeclaration(
	blanked: string,
	declStart: number
): { property: string; value: string } | null {
	let i = declStart - 1;
	while (i >= 0 && /\s/.test(blanked[i])) i -= 1;
	if (i < 0 || blanked[i] !== ';') return null;
	const prevEnd = i;
	let depth = 0;
	let prevStart = 0;
	for (let j = prevEnd - 1; j >= 0; j--) {
		const ch = blanked[j];
		if (ch === ')') depth += 1;
		else if (ch === '(') depth = Math.max(0, depth - 1);
		else if (depth === 0 && (ch === ';' || ch === '{' || ch === '}')) {
			prevStart = j + 1;
			break;
		}
	}
	const text = blanked.slice(prevStart, prevEnd);
	const match = text.match(/(-{0,2}[a-zA-Z_][a-zA-Z0-9_-]*)\s*:/);
	if (!match) return null;
	return {
		property: match[1],
		value: text.slice(match.index! + match[0].length)
	};
}

function looksLikeUnoArbitrary(blanked: string, index: number): boolean {
	const before = blanked.slice(0, index);
	return /[\w.:-]+-\[\s*$/.test(before);
}

function looksLikeSetProperty(blanked: string, index: number): boolean {
	const before = blanked.slice(Math.max(0, index - 240), index);
	return /\.setProperty\s*\(\s*(?:['"`][^'"`]*['"`]|[^,)]+)\s*,/.test(before);
}

function looksLikeStyleAssignment(blanked: string, index: number): boolean {
	const before = blanked.slice(Math.max(0, index - 160), index);
	return /\.style\s*(?:\.\s*[\w-]+|\s*\[\s*['"`][^'"`]+['"`]\s*\])\s*=\s*['"`]\s*$/.test(before);
}

function isCustomProperty(prop: string): boolean {
	return prop.startsWith('--');
}

export function colorMixWithoutFallback(source: string, file: string): string[] {
	const rel = file.includes('/') ? repoPath(file) : file;
	const blanked = blankComments(source);
	const blocks = supportsBlocks(blanked);
	const failures: string[] = [];
	const re = /color-mix\s*\(/gi;
	let match: RegExpExecArray | null;
	while ((match = re.exec(blanked))) {
		const index = match.index;
		const line = blanked.slice(0, index).split('\n').length;
		if (inSupportsCondition(blocks, index)) continue;

		if (looksLikeUnoArbitrary(blanked, index)) {
			failures.push(
				`${rel}:${line}: classe Uno com color-mix() (Safari 16.0). ` +
					`Não há cascata numa classe \`…-[color-mix(…)]\`.`
			);
			continue;
		}
		if (looksLikeSetProperty(blanked, index)) {
			failures.push(
				`${rel}:${line}: setProperty com color-mix() (Safari 16.0). ` +
					`Atribuição JS não cascateia; use hex ou var() sólida.`
			);
			continue;
		}
		if (looksLikeStyleAssignment(blanked, index)) {
			failures.push(`${rel}:${line}: atribuição style.* com color-mix() (Safari 16.0).`);
			continue;
		}

		if (inNegatedColorMixSupportsBody(blocks, index)) {
			failures.push(
				`${rel}:${line}: color-mix() dentro de @supports not (...color-mix...) ` +
					`(Safari 16.0 entra neste bloco; fallback aí não vale).`
			);
			continue;
		}

		const gated = inColorMixSupportsBody(blocks, index);
		const prop = declarationProperty(blanked, index);
		if (!prop) {
			failures.push(`${rel}:${line}: color-mix() sem propriedade CSS`);
			continue;
		}
		if (isCustomProperty(prop)) {
			failures.push(
				`${rel}:${line}: custom property \`${prop}\` com color-mix() ` +
					`(Safari 16.0: cascata não aplica em custom property). Use hex sRGB.`
			);
			continue;
		}
		if (gated) continue;

		const prev = immediatelyPreviousDeclaration(blanked, declarationStart(blanked, index));
		if (!prev || prev.property.toLowerCase() !== prop.toLowerCase()) {
			failures.push(
				`${rel}:${line}: \`${prop}\` usa color-mix() sem fallback imediatamente anterior ` +
					`(Safari 16.0). Declare \`${prop}: <hex|var>\` na declaração anterior.`
			);
			continue;
		}
		if (/color-mix\s*\(/i.test(prev.value)) {
			failures.push(
				`${rel}:${line}: fallback de \`${prop}\` ainda contém color-mix() (Safari 16.0).`
			);
		}
	}
	return failures;
}

describe('color-mix fallback Safari 16.0', () => {
	it('varre .css, .svelte, .ts e uno.config (sem *.test.ts)', () => {
		const files = collectColorMixScanFiles().map(repoPath);
		expect(files.some((file) => file.endsWith('uno.config.ts'))).toBe(true);
		expect(files.some((file) => file.endsWith('.svelte'))).toBe(true);
		expect(files.some((file) => file.endsWith('.css'))).toBe(true);
		expect(files.some((file) => file.endsWith('.ts') && !file.endsWith('uno.config.ts'))).toBe(
			true
		);
		expect(files.every((file) => !isTestFile(file))).toBe(true);
	});

	it('toda color-mix() em CSS/.svelte/.ts/uno.config tem fallback adjacente', () => {
		const files = collectColorMixScanFiles();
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

	it('falha sem fallback; passa com hex/var imediatamente antes', () => {
		const missing = colorMixWithoutFallback(
			`.x { background: color-mix(in srgb, red 10%, white); }\n`,
			'src/app.css'
		);
		expect(missing.join('\n')).toContain('sem fallback');
		const okHex = colorMixWithoutFallback(
			`.x { background: #fff; background: color-mix(in srgb, red 10%, white); }\n`,
			'src/app.css'
		);
		expect(okHex).toEqual([]);
		const okVar = colorMixWithoutFallback(
			`.x { background: var(--canvas-muted); background: color-mix(in srgb, var(--ink) 8%, var(--surface)); }\n`,
			'src/app.css'
		);
		expect(okVar).toEqual([]);
	});

	it('falha custom property com color-mix mesmo com fallback anterior', () => {
		const hits = colorMixWithoutFallback(
			`:root { --w: #fff; --w: color-mix(in srgb, red 10%, white); }\n`,
			'src/app.css'
		);
		expect(hits.join('\n')).toContain('custom property');
		expect(hits.join('\n')).toContain('--w');
	});

	it('falha style= inline sem fallback adjacente', () => {
		const hits = colorMixWithoutFallback(
			`<div style="background: color-mix(in srgb, red 10%, white)"></div>\n`,
			'src/lib/x.svelte'
		);
		expect(hits.join('\n')).toMatch(/style=|sem fallback|background/i);
		const ok = colorMixWithoutFallback(
			`<div style="background: #fff; background: color-mix(in srgb, red 10%, white)"></div>\n`,
			'src/lib/x.svelte'
		);
		expect(ok).toEqual([]);
	});

	it('falha classe Uno bg-[color-mix(...)]', () => {
		const hits = colorMixWithoutFallback(
			`<div class="bg-[color-mix(in_srgb,red_10%,white)]"></div>\n`,
			'src/lib/x.svelte'
		);
		expect(hits.join('\n')).toContain('Uno');
	});

	it('falha color-mix em .ts (setProperty e string)', () => {
		const setProp = colorMixWithoutFallback(
			`el.style.setProperty('background', 'color-mix(in srgb, red 10%, white)');\n`,
			'src/lib/x.ts'
		);
		expect(setProp.join('\n')).toContain('setProperty');
		const custom = colorMixWithoutFallback(
			`el.style.setProperty('--w', 'color-mix(in srgb, red 10%, white)');\n`,
			'src/lib/x.ts'
		);
		expect(custom.join('\n')).toMatch(/setProperty|custom property/);
		const stray = colorMixWithoutFallback(
			`const wash = 'color-mix(in srgb, red 10%, white)';\n`,
			'src/lib/x.ts'
		);
		expect(stray.length).toBeGreaterThan(0);
	});

	it('falha quando o fallback não é a declaração imediatamente anterior', () => {
		const hits = colorMixWithoutFallback(
			`.x { background: #fff; color: red; background: color-mix(in srgb, red 10%, white); }\n`,
			'src/app.css'
		);
		expect(hits.join('\n')).toContain('imediatamente anterior');
	});

	it('aceita color-mix de propriedade direta dentro de @supports', () => {
		const ok = colorMixWithoutFallback(
			`@supports (color: color-mix(in srgb, red 50%, blue)) {\n` +
				`  .x { background: color-mix(in srgb, red 10%, white); }\n` +
				`}\n`,
			'src/app.css'
		);
		expect(ok).toEqual([]);
	});

	it('falha color-mix dentro de @supports not, mesmo com fallback', () => {
		const bare = colorMixWithoutFallback(
			`@supports not (color: color-mix(in srgb, red 50%, blue)) {\n` +
				`  .x { background: color-mix(in srgb, red 10%, white); }\n` +
				`}\n`,
			'src/app.css'
		);
		expect(bare.join('\n')).toContain('@supports not');
		const withFallback = colorMixWithoutFallback(
			`@supports not (color: color-mix(in srgb, red 50%, blue)) {\n` +
				`  .x { background: #fff; background: color-mix(in srgb, red 10%, white); }\n` +
				`}\n`,
			'src/app.css'
		);
		expect(withFallback.join('\n')).toContain('@supports not');
	});

	it('fallback --backdrop tem alfa < 1 nos dois temas', () => {
		const appCss = readFileSync(join(root, 'src/app.css'), 'utf8');
		const dialog = readFileSync(join(root, 'src/lib/components/cv/SampleCvDialog.svelte'), 'utf8');
		const hexes = [...appCss.matchAll(/--backdrop:\s*(#[0-9a-fA-F]{8})\b/g)].map((m) => m[1]);
		expect(hexes).toContain('#181c2073');
		expect(hexes).toContain('#e0e3e873');
		expect(hexes).toContain('#1a233073');
		for (const hex of hexes) {
			const alpha = Number.parseInt(hex.slice(7, 9), 16) / 255;
			expect(alpha, hex).toBeLessThan(1);
			expect(alpha, hex).toBeGreaterThan(0);
		}
		const light = appCss.slice(
			appCss.indexOf(':root {'),
			appCss.indexOf(":root[data-theme='dark']")
		);
		const dark = appCss.slice(
			appCss.indexOf(":root[data-theme='dark']"),
			appCss.indexOf('.paper-sheet')
		);
		expect(light).toMatch(/--backdrop:\s*#181c2073/);
		expect(dark).toMatch(/--backdrop:\s*#e0e3e873/);
		expect(dialog).toMatch(
			/background:\s*var\(--backdrop\);\s*background:\s*color-mix\(in srgb, var\(--ink\) 45%, transparent\)/
		);
	});
});
