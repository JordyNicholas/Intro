import { readdirSync, readFileSync } from 'node:fs';
import { extname, join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(import.meta.dirname, '../../..');

/**
 * R10/T1–T3: `--md-sys-color-outline-variant` (e alias) é SOMENTE decorativo.
 * Borda funcional (border/outline/ring/box-shadow de foco, stroke de SVG de
 * controle, style:border-*) usa `--md-sys-color-outline`.
 *
 * Allowlist: arquivo + seletor exato + token exato (não substring da linha).
 * Hoje o CSS gerado não é importado: lista vazia; o teste deve passar.
 */
const DECORATIVE_ALLOWLIST: ReadonlyArray<{
	file: string;
	selector: string;
	token: string;
	reason: string;
}> = [
	// Nenhum uso no app ainda (CSS gerado não importado). Exemplo futuro:
	// {
	// 	file: 'src/routes/app/+page.svelte',
	// 	selector: 'border-t',
	// 	token: 'outline-variant',
	// 	reason: 'separador de seção (WCAG 1.4.11 isento)'
	// }
];

type AllowlistEntry = (typeof DECORATIVE_ALLOWLIST)[number];

/** Únicos nomes de cor Uno permitidos como alias de outline-variant. */
const ALLOWED_ALIAS_KEYS = new Set(['divider', 'outline-variant']);

/** Nome genérico atual: mapeá-lo para outline-variant vaza o token em todo `border-rule`. */
const FORBIDDEN_GENERIC_ALIAS_KEYS = new Set(['rule', 'border', 'outline']);

const SCAN_EXTENSIONS = new Set(['.svelte', '.css', '.ts']);

const SKIP_FILES = new Set([
	'src/lib/theme/m3-tokens.generated.css',
	'src/lib/theme/outline-variant-lint.test.ts',
	'src/lib/theme/m3-contrast-pairs.ts'
]);

const TOKEN_NAMES = ['--md-sys-color-outline-variant', 'md-sys-color-outline-variant'];

/** Propriedades CSS de borda/foco — `outline-variant` não é propriedade. */
const CSS_PROP =
	'(?:border(?:-[a-z0-9-]+)?|outline(?:-(?:color|style|width|offset))?|box-shadow|stroke)';

const UNO_EDGE = '(?:border|outline|ring|divide|shadow)';

const COLORS_MISSING =
	'uno.config.ts: não encontrei o objeto theme.colors (parse por chaves balanceadas, independente de indentação). Sem essa lista o lint de outline-variant não valida aliases.';

function repoPath(file: string): string {
	const normalized = file.replaceAll('\\', '/');
	if (!normalized.startsWith('/')) return normalized;
	return relative(root, file).replaceAll('\\', '/');
}

function escapeRegExp(value: string): string {
	return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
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

function skipQuoted(src: string, i: number): number {
	const q = src[i];
	if (q !== "'" && q !== '"' && q !== '`') return i;
	i += 1;
	while (i < src.length) {
		if (src[i] === '\\') {
			i += 2;
			continue;
		}
		if (src[i] === q) return i + 1;
		i += 1;
	}
	return i;
}

function extractBalancedObject(src: string, openBrace: number): string | null {
	let depth = 0;
	for (let i = openBrace; i < src.length; i++) {
		const ch = src[i];
		if (ch === "'" || ch === '"' || ch === '`') {
			i = skipQuoted(src, i) - 1;
			continue;
		}
		if (src.startsWith('//', i)) {
			const nl = src.indexOf('\n', i);
			i = nl < 0 ? src.length - 1 : nl;
			continue;
		}
		if (src.startsWith('/*', i)) {
			const end = src.indexOf('*/', i + 2);
			i = end < 0 ? src.length - 1 : end + 1;
			continue;
		}
		if (ch === '{') depth += 1;
		else if (ch === '}') {
			depth -= 1;
			if (depth === 0) return src.slice(openBrace + 1, i);
		}
	}
	return null;
}

function extractColorsBlock(unoSource: string): string | null {
	const marker = unoSource.match(/colors\s*:\s*\{/);
	if (!marker || marker.index === undefined) return null;
	const open = unoSource.indexOf('{', marker.index);
	if (open < 0) return null;
	return extractBalancedObject(unoSource, open);
}

function parseUnoColors(unoSource: string): {
	entries: Array<[string, string]>;
	error?: string;
} {
	const block = extractColorsBlock(unoSource);
	if (block === null) return { entries: [], error: COLORS_MISSING };
	const entries: Array<[string, string]> = [];
	for (const match of block.matchAll(/(['"]?)([A-Za-z0-9-]+)\1:\s*['`]([^'`]*?)['`]/g)) {
		entries.push([match[2], match[3]]);
	}
	return { entries };
}

function aliasesFromUno(unoSource: string): { aliases: string[]; error?: string } {
	const parsed = parseUnoColors(unoSource);
	if (parsed.error) return { aliases: ['outline-variant'], error: parsed.error };
	const aliases = new Set<string>(['outline-variant']);
	for (const [key, value] of parsed.entries) {
		if (/outline-variant/i.test(value) || /md-sys-color-outline-variant/i.test(value)) {
			aliases.add(key);
		}
	}
	return { aliases: [...aliases] };
}

function forbiddenAliasMappings(unoSource: string): string[] {
	const parsed = parseUnoColors(unoSource);
	if (parsed.error) return [parsed.error];
	const failures: string[] = [];
	for (const [key, value] of parsed.entries) {
		if (!/outline-variant/i.test(value) && !/md-sys-color-outline-variant/i.test(value)) continue;
		if (FORBIDDEN_GENERIC_ALIAS_KEYS.has(key) || !ALLOWED_ALIAS_KEYS.has(key)) {
			failures.push(
				`uno.config.ts: colors.${key} aponta para outline-variant (nome genérico). ` +
					`Use só \`divider\` (= outline-variant) e \`outline\` para borda funcional.`
			);
		}
	}
	return failures;
}

function isCustomPropertyDefinition(blanked: string, index: number): boolean {
	return /^--md-sys-color-outline-variant\s*:/.test(blanked.slice(index, index + 80));
}

function isQuotedIdentifier(blanked: string, index: number, name: string): boolean {
	const before = blanked.slice(Math.max(0, index - 1), index);
	const after = blanked.slice(index + name.length, index + name.length + 1);
	return /['"]/.test(before) && /['"]/.test(after);
}

function statementBefore(blanked: string, index: number): string {
	let depth = 0;
	for (let i = index - 1; i >= 0; i--) {
		const ch = blanked[i];
		if (ch === ')') depth += 1;
		else if (ch === '(') depth = Math.max(0, depth - 1);
		else if (depth === 0 && (ch === ';' || ch === '{' || ch === '}')) {
			return blanked.slice(i + 1, index);
		}
	}
	return blanked.slice(0, index);
}

function classTokenAt(blanked: string, index: number): string {
	let start = index;
	while (start > 0 && !/[\s"'`=]/.test(blanked[start - 1] ?? '')) start -= 1;
	let end = index;
	while (end < blanked.length && !/[\s"'`=]/.test(blanked[end] ?? '')) end += 1;
	return blanked.slice(start, end);
}

function classAttributeAt(blanked: string, index: number): string | null {
	const before = blanked.slice(0, index);
	const open = before.search(/class(?:Name)?(?:\s*=\s*|\s*:\s*)["'`]/);
	if (open < 0) {
		const last = Math.max(
			before.lastIndexOf('class="'),
			before.lastIndexOf("class='"),
			before.lastIndexOf('class={`'),
			before.lastIndexOf('className="')
		);
		if (last < 0) return null;
		const qIndex = last + before.slice(last).search(/["'`]/);
		const q = before[qIndex];
		if (!q) return null;
		const after = blanked.slice(index);
		const close = after.indexOf(q);
		return before.slice(qIndex + 1) + (close < 0 ? after : after.slice(0, close));
	}
	const fromLast = before.lastIndexOf('class');
	const slice = before.slice(fromLast);
	const qMatch = slice.match(/class(?:Name)?(?:\s*=\s*|\s*:\s*)(["'`])/);
	if (!qMatch) return null;
	const q = qMatch[1];
	const qAt = fromLast + slice.indexOf(q);
	const after = blanked.slice(index);
	const close = after.indexOf(q);
	return before.slice(qAt + 1) + (close < 0 ? after : after.slice(0, close));
}

function cssRuleSelector(blanked: string, index: number): string | null {
	const before = blanked.slice(0, index);
	const open = before.lastIndexOf('{');
	if (open < 0) return null;
	const prev = Math.max(before.lastIndexOf('}', open), before.lastIndexOf(';', open));
	const raw = before.slice(prev + 1, open).trim();
	if (!raw || /[{}]/.test(raw)) return null;
	const lastLine = raw.split('\n').pop()?.trim() ?? raw;
	return lastLine.replace(/\s+/g, ' ').slice(0, 80);
}

function isUnoEdgeClass(classTok: string): boolean {
	const bare =
		classTok
			.replace(/\/\d+$/, '')
			.split(':')
			.pop() ?? '';
	if (/^outline-variant$/.test(bare)) return false;
	return new RegExp(String.raw`^${UNO_EDGE}(?:-|\[|$)`, 'i').test(bare);
}

function isNestedTokenMatch(blanked: string, index: number, name: string): boolean {
	if (name === '--md-sys-color-outline-variant') return false;
	const from = Math.max(0, index - 28);
	const around = blanked.slice(from, index + name.length);
	const full = around.lastIndexOf('--md-sys-color-outline-variant');
	return full >= 0 && from + full <= index;
}

function isEdgeUse(blanked: string, index: number, alias: string): boolean {
	const stmt = statementBefore(blanked, index);
	if (new RegExp(String.raw`(?:style\s*:\s*)?\b${CSS_PROP}\s*:`, 'i').test(stmt)) {
		return true;
	}
	if (
		/\bstyle\s*:\s*(?:border|outline|box-shadow|stroke)[a-z-]*\s*=/i.test(stmt) ||
		/\bstyle\s*\.\s*(?:border(?:Color|TopColor|BottomColor|LeftColor|RightColor)?|outline(?:Color)?|boxShadow|stroke)\s*=/i.test(
			stmt
		)
	) {
		return true;
	}
	if (/\bstroke\s*=/i.test(stmt)) return true;
	const classTok = classTokenAt(blanked, index);
	if (isUnoEdgeClass(classTok)) return true;
	if (new RegExp(String.raw`${UNO_EDGE}(?:-[a-z0-9-]+)*-\s*$`, 'i').test(stmt)) return true;
	const prefix = new RegExp(
		String.raw`${UNO_EDGE}(?:-(?:t|b|l|r|x|y|s|e|inline|block|start|end|color))*-(?:${escapeRegExp(alias)})$`,
		'i'
	);
	const trimmed = stmt.replace(/[\s"'`]+$/g, '');
	if (prefix.test(trimmed.split(/[\s"'`]/).pop() ?? '')) return true;
	return false;
}

function occurrenceSelector(blanked: string, index: number, alias: string): string {
	const classTok = classTokenAt(blanked, index);
	if (isUnoEdgeClass(classTok)) {
		const attr = classAttributeAt(blanked, index) ?? '';
		const direction = attr.match(
			/\b(border-[tblrxy]|divide-[xy]|border-t|border-b|border-l|border-r|border-y|border-x)\b/
		);
		if (direction) return direction[1];
		return classTok.replace(/\/\d+$/, '').replace(/^.*:/, '');
	}
	if (
		/\bstyle\s*:\s*(?:border|outline|box-shadow|stroke)[a-z-]*/i.test(
			statementBefore(blanked, index)
		)
	) {
		const m = statementBefore(blanked, index).match(
			/\bstyle\s*:\s*((?:border|outline|box-shadow|stroke)[a-z-]*)/i
		);
		return m ? `style:${m[1]}` : `style:${alias}`;
	}
	if (/\bstyle\s*\.\s*[A-Za-z]+/.test(statementBefore(blanked, index))) {
		const m = statementBefore(blanked, index).match(/\bstyle\s*\.\s*([A-Za-z]+)/);
		return m ? `style.${m[1]}` : `style.${alias}`;
	}
	const rule = cssRuleSelector(blanked, index);
	if (rule) return rule;
	if (/\bstroke\s*[:=]/i.test(statementBefore(blanked, index))) return 'stroke';
	return classTok || alias;
}

function collectIndirectAliases(source: string, seeds: readonly string[]): string[] {
	const blanked = blankComments(source);
	const known = new Set(seeds.map((item) => item.toLowerCase()));
	const found: string[] = [];
	let changed = true;
	while (changed) {
		changed = false;
		const def = /--([a-z0-9-]+)\s*:/gi;
		let match: RegExpExecArray | null;
		while ((match = def.exec(blanked))) {
			const name = match[1];
			if (name === 'md-sys-color-outline-variant') continue;
			let end = match.index + match[0].length;
			let depth = 0;
			for (let i = end; i < blanked.length; i++) {
				if (blanked[i] === '(') depth += 1;
				else if (blanked[i] === ')') depth = Math.max(0, depth - 1);
				else if ((blanked[i] === ';' || blanked[i] === '}') && depth === 0) {
					end = i;
					break;
				}
				end = i + 1;
			}
			const value = blanked.slice(match.index + match[0].length, end);
			const hitsKnown = [...known].some((token) =>
				new RegExp(escapeRegExp(token), 'i').test(value)
			);
			if (!hitsKnown) continue;
			for (const alias of [`--${name}`, name]) {
				if (!known.has(alias.toLowerCase())) {
					known.add(alias.toLowerCase());
					found.push(alias);
					changed = true;
				}
			}
		}
	}
	return found;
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

export function scanSource(
	source: string,
	file: string,
	aliasNames: readonly string[],
	allowlist: readonly AllowlistEntry[] = DECORATIVE_ALLOWLIST
): string[] {
	const rel = file.includes('/') || file.includes('\\') ? repoPath(file) : file;
	const blanked = blankComments(source);
	const names = [
		...new Set([
			...TOKEN_NAMES,
			...aliasNames,
			...collectIndirectAliases(source, [...TOKEN_NAMES, ...aliasNames])
		])
	].sort((a, b) => b.length - a.length);
	const failures: string[] = [];
	for (const name of names) {
		const re = new RegExp(escapeRegExp(name), 'gi');
		let match: RegExpExecArray | null;
		while ((match = re.exec(blanked))) {
			if (isCustomPropertyDefinition(blanked, match.index)) continue;
			if (isQuotedIdentifier(blanked, match.index, match[0])) continue;
			if (isNestedTokenMatch(blanked, match.index, name)) continue;
			if (!isEdgeUse(blanked, match.index, name)) continue;
			const line = blanked.slice(0, match.index).split('\n').length;
			const lineText = source.split('\n')[line - 1] ?? '';
			const selector = occurrenceSelector(blanked, match.index, name);
			const allowed = allowlist.some(
				(item) => item.file === rel && item.selector === selector && item.token === name
			);
			if (allowed) continue;
			failures.push(
				`${rel}:${line}: uso de \`${name}\` em borda/outline/ring (seletor \`${selector}\`). ` +
					`Use \`outline\` para borda funcional (input, button, chip, focus); ` +
					`usos decorativos (divisores) devem estar na DECORATIVE_ALLOWLIST ` +
					`(arquivo + seletor + token exatos). Trecho: ${lineText.trim().slice(0, 120)}`
			);
		}
	}
	return failures;
}

describe('R10 outline-variant só decorativo', () => {
	const unoSource = readFileSync(join(root, 'uno.config.ts'), 'utf8');
	const unoAliases = aliasesFromUno(unoSource);

	it('varre src/**/*.{svelte,css,ts} e uno.config.ts; zero usos funcionais hoje', () => {
		expect(unoAliases.error, unoAliases.error).toBeUndefined();
		const files = collectFiles().filter((file) => !SKIP_FILES.has(repoPath(file)));
		expect(files.some((file) => repoPath(file).endsWith('uno.config.ts'))).toBe(true);
		expect(files.some((file) => repoPath(file).includes('src/'))).toBe(true);
		const seed = unoAliases.aliases;
		const extra = files.flatMap((file) =>
			collectIndirectAliases(readFileSync(file, 'utf8'), [...TOKEN_NAMES, ...seed])
		);
		const aliasNames = [...new Set([...seed, ...extra])];
		const failures = [
			...forbiddenAliasMappings(unoSource),
			...files.flatMap((file) => scanSource(readFileSync(file, 'utf8'), file, aliasNames))
		];
		expect(failures, failures.join('\n')).toEqual([]);
	});

	it('não mapeia o nome genérico `rule` para outline-variant', () => {
		expect(unoSource).toContain("rule: 'var(--rule)'");
		expect(unoSource).not.toMatch(/rule:\s*['`][^'`]*outline-variant/);
		expect(forbiddenAliasMappings(unoSource)).toEqual([]);
	});

	it('falha se outline-variant for borda de botão/input/chip/foco', () => {
		const button = scanSource(
			'<button class="border-0 border-b border-outline-variant bg-transparent">API</button>\n',
			'src/routes/setup/ai/+page.svelte',
			['outline-variant']
		);
		expect(button.join('\n')).toContain('border-outline-variant');
		expect(button.join('\n')).toContain('Use `outline` para borda funcional');

		const input = scanSource(
			'input { border-color: var(--md-sys-color-outline-variant); }\n',
			'src/app.css',
			['outline-variant']
		);
		expect(input.join('\n')).toContain('--md-sys-color-outline-variant');

		const chip = scanSource(
			'<button class="chip-btn ring-outline-variant">Tag</button>\n',
			'src/lib/components/Chip.svelte',
			['outline-variant']
		);
		expect(chip.join('\n')).toContain('ring-outline-variant');

		const focus = scanSource(
			':focus-visible { outline: 2px solid var(--md-sys-color-outline-variant); }\n',
			'src/app.css',
			['outline-variant']
		);
		expect(focus.join('\n')).toContain('outline');
	});

	it('falha divisor sem allowlist; a definição do token não conta como uso', () => {
		const divider = scanSource(
			'<section class="border-t border-outline-variant/70 pt-8"></section>\n',
			'src/routes/app/+page.svelte',
			['outline-variant']
		);
		expect(divider.length).toBeGreaterThan(0);

		const definition = scanSource(
			':root { --md-sys-color-outline-variant: #c1c7ce; }\n',
			'src/lib/theme/m3-tokens.generated.css',
			['outline-variant']
		);
		expect(definition).toEqual([]);
	});

	it('falha se `rule` no Uno apontar para outline-variant', () => {
		const mapped = forbiddenAliasMappings(`
		colors: {
			rule: 'var(--md-sys-color-outline-variant)',
			divider: 'var(--md-sys-color-outline-variant)'
		}
`);
		expect(mapped.join('\n')).toContain('colors.rule');
		expect(mapped.join('\n')).not.toContain('colors.divider');
	});

	it('a allowlist de divisores está comentada (vazia enquanto o CSS não entra no app)', () => {
		expect(DECORATIVE_ALLOWLIST).toEqual([]);
		const self = readFileSync(join(root, 'src/lib/theme/outline-variant-lint.test.ts'), 'utf8');
		expect(self).toContain('separador de seção (WCAG 1.4.11 isento)');
		expect(self).toContain('DECORATIVE_ALLOWLIST');
		expect(self).toContain('selector:');
		expect(self).toContain('token:');
	});
});

describe('T1 falsos negativos (positivo falha, negativo passa)', () => {
	const token = '--md-sys-color-outline-variant';
	const aliases = ['outline-variant'];

	it('color-mix(…outline-variant…) em border/outline', () => {
		const positive = scanSource(
			`.x { border: 1px solid color-mix(in srgb, var(${token}) 60%, transparent); }\n`,
			'src/app.css',
			aliases
		);
		expect(positive.join('\n')).toContain(token);
		const outlineMix = scanSource(
			`button:focus { outline: 2px solid color-mix(in srgb, var(${token}) 80%, white); }\n`,
			'src/app.css',
			aliases
		);
		expect(outlineMix.length).toBeGreaterThan(0);
		const negative = scanSource(
			`.x { background: color-mix(in srgb, var(${token}) 60%, transparent); }\n`,
			'src/app.css',
			aliases
		);
		expect(negative).toEqual([]);
	});

	it('classe Uno arbitrária border-[var(--md-sys-color-outline-variant)] (e ring/outline)', () => {
		const border = scanSource(
			`<button class="border-[var(${token})]">ok</button>\n`,
			'src/lib/components/Chip.svelte',
			aliases
		);
		expect(border.join('\n')).toContain('border-[');
		const ring = scanSource(
			`<input class="ring-[var(${token})]" />\n`,
			'src/lib/components/Chip.svelte',
			aliases
		);
		expect(ring.length).toBeGreaterThan(0);
		const outline = scanSource(
			`<button class="outline-[var(${token})]">ok</button>\n`,
			'src/lib/components/Chip.svelte',
			aliases
		);
		expect(outline.length).toBeGreaterThan(0);
		const negative = scanSource(
			`<p class="bg-[var(${token})] text-[var(${token})]">ok</p>\n`,
			'src/lib/components/Chip.svelte',
			aliases
		);
		expect(negative).toEqual([]);
	});

	it('box-shadow usado como anel de foco', () => {
		const positive = scanSource(
			`:focus-visible { box-shadow: 0 0 0 2px var(${token}); }\n`,
			'src/app.css',
			aliases
		);
		expect(positive.join('\n')).toContain('box-shadow');
		const unoShadow = scanSource(
			`<button class="shadow-[0_0_0_2px_var(${token})]">ok</button>\n`,
			'src/lib/components/Chip.svelte',
			aliases
		);
		expect(unoShadow.length).toBeGreaterThan(0);
		const negative = scanSource(
			`.x { text-shadow: 0 0 2px var(${token}); }\n`,
			'src/app.css',
			aliases
		);
		expect(negative).toEqual([]);
	});

	it('style:border-color em Svelte', () => {
		const positive = scanSource(
			`<button style:border-color="var(${token})">ok</button>\n`,
			'src/lib/components/Chip.svelte',
			aliases
		);
		expect(positive.join('\n')).toContain('style:border-color');
		const negative = scanSource(
			`<button style:color="var(${token})">ok</button>\n`,
			'src/lib/components/Chip.svelte',
			aliases
		);
		expect(negative).toEqual([]);
	});

	it('style.borderColor em TS', () => {
		const positive = scanSource(
			`el.style.borderColor = 'var(${token})';\n`,
			'src/lib/theme/apply.ts',
			aliases
		);
		expect(positive.join('\n')).toContain('style.borderColor');
		const negative = scanSource(
			`el.style.color = 'var(${token})';\n`,
			'src/lib/theme/apply.ts',
			aliases
		);
		expect(negative).toEqual([]);
	});

	it('stroke em SVG funcional', () => {
		const positive = scanSource(
			`<button type="button"><svg><path stroke="var(${token})" /></svg></button>\n`,
			'src/lib/components/studio/ThemeToggle.svelte',
			aliases
		);
		expect(positive.join('\n')).toContain('stroke');
		const cssStroke = scanSource(
			`.icon:focus path { stroke: var(${token}); }\n`,
			'src/app.css',
			aliases
		);
		expect(cssStroke.length).toBeGreaterThan(0);
		const negative = scanSource(
			`<svg><path fill="var(${token})" /></svg>\n`,
			'src/lib/components/studio/ThemeToggle.svelte',
			aliases
		);
		expect(negative).toEqual([]);
	});

	it('variável intermediária --rule: var(--md-sys-color-outline-variant) usada em borda', () => {
		const positive = scanSource(
			`:root { --rule: var(${token}); }\n.theme-toggle { border: 1px solid color-mix(in srgb, var(--rule) 80%, transparent); }\n`,
			'src/lib/components/studio/ThemeToggle.svelte',
			aliases
		);
		expect(positive.join('\n')).toMatch(/--rule|rule/);
		const negative = scanSource(
			`:root { --rule: var(${token}); }\n.x { color: var(--rule); background: var(--rule); }\n`,
			'src/app.css',
			aliases
		);
		expect(negative).toEqual([]);
	});
});

describe('T1 ThemeToggle (--rule hoje vs U-F2-2)', () => {
	it('não aponta ThemeToggle hoje: --rule ainda é hex, não outline-variant', () => {
		const file = join(root, 'src/lib/components/studio/ThemeToggle.svelte');
		const hits = scanSource(
			readFileSync(file, 'utf8'),
			'src/lib/components/studio/ThemeToggle.svelte',
			['outline-variant']
		);
		expect(hits).toEqual([]);
		const css = readFileSync(join(root, 'src/app.css'), 'utf8');
		expect(css).toMatch(/--rule:\s*#[0-9a-fA-F]{6}/);
		expect(css).not.toMatch(/--rule:\s*var\(--md-sys-color-outline-variant\)/);
	});
});

describe('T2 parse de theme.colors no Uno', () => {
	it('falha com mensagem clara se não encontrar a lista de cores', () => {
		const failures = forbiddenAliasMappings(
			'export default defineConfig({ theme: { fontFamily: { sans: "x" } } })'
		);
		expect(failures).toEqual([COLORS_MISSING]);
		expect(aliasesFromUno('const x = 1').error).toBe(COLORS_MISSING);
	});

	it('acha colors sem depender de indentação com tab', () => {
		const compact = `export default defineConfig({theme:{colors:{rule:'var(--rule)',divider:'var(--md-sys-color-outline-variant)'}}})`;
		expect(parseUnoColors(compact).error).toBeUndefined();
		expect(parseUnoColors(compact).entries).toEqual([
			['rule', 'var(--rule)'],
			['divider', 'var(--md-sys-color-outline-variant)']
		]);
		const mapped = forbiddenAliasMappings(compact);
		expect(mapped).toEqual([]);
		expect(aliasesFromUno(compact).aliases).toContain('divider');
	});
});

describe('T3 allowlist por arquivo+seletor+token exatos', () => {
	it('uso funcional na mesma linha de uma exceção decorativa falha', () => {
		const src =
			'<section class="border-t border-outline-variant"></section><button class="border-b border-outline-variant">x</button>\n';
		const file = 'src/routes/app/+page.svelte';
		const allowlist: AllowlistEntry[] = [
			{
				file,
				selector: 'border-t',
				token: 'outline-variant',
				reason: 'divisor de seção'
			}
		];
		const hits = scanSource(src, file, ['outline-variant'], allowlist);
		expect(hits.join('\n')).toContain('border-b');
		expect(hits.join('\n')).toContain('seletor `border-b`');
		expect(hits.some((item) => item.includes('seletor `border-t`'))).toBe(false);
		const none = scanSource(src, file, ['outline-variant'], []);
		expect(none.length).toBeGreaterThan(hits.length);
	});
});
