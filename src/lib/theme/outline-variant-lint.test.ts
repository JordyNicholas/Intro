import { readdirSync, readFileSync } from 'node:fs';
import { extname, join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(import.meta.dirname, '../../..');

/**
 * R10 + L1–L5 + M1–M5: `--md-sys-color-outline-variant` (e alias) é SOMENTE
 * decorativo. Borda funcional usa `--md-sys-color-outline`.
 *
 * Allowlist: arquivo + elemento + linha + propriedade + token exatos.
 * `line` é a linha do TOKEN (não a do elemento, se `class` quebra em várias
 * linhas). Em CSS, `element` é o seletor (ex.: `.row`), não a tag.
 * Uma entrada libera UMA ocorrência; dois <hr> iguais na mesma linha pedem
 * duas entradas. Arquivo inexistente ou fora do conjunto varrido é órfã (M1).
 * Allowlist vazia: o app ainda não usa outline-variant (aliases usam outline).
 */
const DECORATIVE_ALLOWLIST: ReadonlyArray<{
	file: string;
	element: string;
	line: number;
	property: string;
	token: string;
	reason: string;
}> = [
	// Nenhum uso de outline-variant no app ainda. Exemplo futuro:
	// {
	// 	file: 'src/routes/app/+page.svelte',
	// 	element: 'section',
	// 	line: 95,
	// 	property: 'border-t',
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

/** Nomes em setProperty / CSS que contam como borda (inclui `border-color`). */
const SET_PROP = '(?:border(?:-[a-z]+)*|outline(?:-[a-z]+)*|stroke|box-shadow)';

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

function skipQuotedBackward(src: string, close: number): number {
	const q = src[close];
	for (let i = close - 1; i >= 0; i--) {
		if (src[i] !== q) continue;
		let bs = 0;
		for (let j = i - 1; j >= 0 && src[j] === '\\'; j--) bs += 1;
		if (bs % 2 === 0) return i;
	}
	return 0;
}

function statementBefore(blanked: string, index: number): string {
	let depth = 0;
	for (let i = index - 1; i >= 0; i--) {
		const ch = blanked[i];
		if (ch === "'" || ch === '"' || ch === '`') {
			i = skipQuotedBackward(blanked, i);
			continue;
		}
		if (ch === ')') depth += 1;
		else if (ch === '(') depth = Math.max(0, depth - 1);
		else if (depth === 0 && (ch === ';' || ch === '{' || ch === '}')) {
			return blanked.slice(i + 1, index);
		}
	}
	return blanked.slice(0, index);
}

function statementAfter(blanked: string, index: number): string {
	let depth = 0;
	let quote: string | null = null;
	for (let i = index; i < blanked.length; i++) {
		const ch = blanked[i];
		if (quote) {
			if (ch === '\\') {
				i += 1;
				continue;
			}
			if (ch === quote) quote = null;
			continue;
		}
		if (ch === "'" || ch === '"' || ch === '`') {
			quote = ch;
			continue;
		}
		if (ch === '(') depth += 1;
		else if (ch === ')') depth = Math.max(0, depth - 1);
		else if (depth === 0 && (ch === ';' || ch === '{' || ch === '}')) {
			return blanked.slice(index, i);
		}
	}
	return blanked.slice(index);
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
	const re = /class(?:Name)?(?:\s*=\s*|\s*:\s*)(["'`])/gi;
	let last: RegExpExecArray | null = null;
	let match: RegExpExecArray | null;
	while ((match = re.exec(before))) last = match;
	if (!last) return null;
	const q = last[1];
	const contentStart = last.index + last[0].length;
	const after = blanked.slice(index);
	const close = after.indexOf(q);
	return before.slice(contentStart) + (close < 0 ? '' : after.slice(0, close));
}

function maskSvelteTemplateText(src: string): string {
	let out = '';
	let i = 0;
	const lower = src.toLowerCase();
	while (i < src.length) {
		if (lower.startsWith('<script', i)) {
			const end = lower.indexOf('</script>', i);
			const stop = end < 0 ? src.length : end + '</script>'.length;
			out += src.slice(i, stop);
			i = stop;
			continue;
		}
		if (lower.startsWith('<style', i)) {
			const end = lower.indexOf('</style>', i);
			const stop = end < 0 ? src.length : end + '</style>'.length;
			out += src.slice(i, stop);
			i = stop;
			continue;
		}
		if (src[i] === '{') {
			let depth = 0;
			let j = i;
			for (; j < src.length; j++) {
				if (src[j] === '{') depth += 1;
				else if (src[j] === '}') {
					depth -= 1;
					if (depth === 0) {
						j += 1;
						break;
					}
				}
			}
			out += src.slice(i, j);
			i = j;
			continue;
		}
		if (src[i] === '<') {
			let j = i + 1;
			let quote: string | null = null;
			while (j < src.length) {
				const ch = src[j];
				if (quote) {
					if (ch === quote) quote = null;
					j += 1;
					continue;
				}
				if (ch === '"' || ch === "'" || ch === '`') {
					quote = ch;
					j += 1;
					continue;
				}
				if (ch === '>') {
					j += 1;
					break;
				}
				j += 1;
			}
			out += src.slice(i, j);
			i = j;
			continue;
		}
		out += src[i] === '\n' ? '\n' : ' ';
		i += 1;
	}
	return out;
}

function nearestElement(blanked: string, index: number): string {
	const before = blanked.slice(0, index);
	const openStyle = before.toLowerCase().lastIndexOf('<style');
	const closeStyle = before.toLowerCase().lastIndexOf('</style>');
	if (openStyle > closeStyle) {
		return cssRuleSelector(blanked, index) ?? '';
	}
	const tags = [...before.matchAll(/<\/?([A-Za-z][\w:-]*)/g)];
	for (let i = tags.length - 1; i >= 0; i--) {
		const full = tags[i][0];
		const name = tags[i][1].toLowerCase();
		if (full.startsWith('</')) continue;
		if (name === 'script' || name === 'style') continue;
		return name;
	}
	return cssRuleSelector(blanked, index) ?? '';
}

function cssRuleSelector(blanked: string, index: number): string | null {
	const before = blanked.slice(0, index);
	let open = before.lastIndexOf('{');
	while (open > 0 && before[open - 1] === '$') {
		open = before.lastIndexOf('{', open - 1);
	}
	if (open < 0) return null;
	const prev = Math.max(before.lastIndexOf('}', open), before.lastIndexOf(';', open));
	const raw = before.slice(prev + 1, open).trim();
	if (!raw || /[{}]/.test(raw)) return null;
	const lastLine = raw.split('\n').pop()?.trim() ?? raw;
	return lastLine.replace(/\s+/g, ' ').slice(0, 80);
}

function unoBare(classTok: string): string {
	return classTok.replace(/\/\d+$/, '').replace(/^(?:[a-z-]+:)+/, '');
}

function isUnoEdgeClass(classTok: string): boolean {
	const bare = unoBare(classTok);
	if (/^outline-variant$/.test(bare)) return false;
	return new RegExp(String.raw`^${UNO_EDGE}(?:-|\[|$)`, 'i').test(bare);
}

function parseShadowLengths(
	raw: string
): { x: number; y: number; blur: number; spread: number } | null {
	const nums = [...raw.replace(/_/g, ' ').matchAll(/(-?[\d.]+)(?:px|rem|em)?/g)].map((item) =>
		Number(item[1])
	);
	if (nums.length < 2) return null;
	const [x, y, blur = 0, spread = 0] = nums;
	return { x, y, blur, spread };
}

function shadowValueFrom(stmt: string, classTok: string): string {
	const uno = classTok.match(/shadow-\[([^\]]+)\]/i);
	if (uno) return uno[1];
	const css = stmt.match(/box-shadow\s*:\s*([^;{]+)/i);
	return css ? css[1] : '';
}

/** Camadas de `box-shadow` (vírgula de nível superior; parênteses preservados). */
function splitShadowLayers(value: string): string[] {
	const parts: string[] = [];
	let depth = 0;
	let start = 0;
	for (let i = 0; i < value.length; i++) {
		const ch = value[i];
		if (ch === '(') depth += 1;
		else if (ch === ')') depth = Math.max(0, depth - 1);
		else if (ch === ',' && depth === 0) {
			parts.push(value.slice(start, i).trim());
			start = i + 1;
		}
	}
	parts.push(value.slice(start).trim());
	return parts.filter(Boolean);
}

function shadowLayerForToken(shadowValue: string, token: string): string {
	const layers = splitShadowLayers(shadowValue);
	if (layers.length <= 1) return shadowValue;
	const hit = layers.find((layer) => new RegExp(escapeRegExp(token), 'i').test(layer));
	return hit ?? shadowValue;
}

function boxShadowKind(
	stmt: string,
	classTok: string,
	ruleSelector: string | null,
	token: string
): 'ring' | 'elevation' | 'unknown' {
	const inFocus =
		/:focus(?:-visible)?\b/.test(ruleSelector ?? '') ||
		/(?:^|:)focus(?:-visible)?:/.test(classTok) ||
		/:focus(?:-visible)?\b/.test(stmt);
	if (inFocus) return 'ring';
	const raw = shadowLayerForToken(shadowValueFrom(stmt, classTok), token);
	const lengths = parseShadowLengths(raw);
	if (!lengths) return 'unknown';
	if (lengths.x === 0 && lengths.y === 0 && lengths.blur === 0 && lengths.spread !== 0) {
		return 'ring';
	}
	if (lengths.y !== 0 || (lengths.blur > 0 && lengths.spread === 0)) return 'elevation';
	return 'unknown';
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
	const decl = stmt + statementAfter(blanked, index);
	const classTok = classTokenAt(blanked, index);
	const rule = cssRuleSelector(blanked, index);
	if (/\bbox-shadow\s*:/i.test(decl) || /^shadow-\[/i.test(unoBare(classTok))) {
		return boxShadowKind(decl, classTok, rule, alias) !== 'elevation';
	}
	if (new RegExp(String.raw`(?:style\s*:\s*)?\b${CSS_PROP}\s*:`, 'i').test(stmt)) {
		return true;
	}
	if (
		/\bstyle\s*:\s*(?:border|outline|box-shadow|stroke)[a-z-]*\s*=/i.test(decl) ||
		/\bstyle\s*\.\s*(?:border(?:Color|TopColor|BottomColor|LeftColor|RightColor)?|outline(?:Color)?|boxShadow|stroke)\s*=/i.test(
			decl
		) ||
		isSetPropertyEdge(decl)
	) {
		return true;
	}
	if (/\bstroke\s*=/i.test(stmt)) return true;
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

function setPropertyArg(stmt: string): { kind: 'static' | 'dynamic' | 'none'; name: string } {
	const quoted = stmt.match(/\.setProperty\s*\(\s*(['"])([^'"]*)\1/);
	if (quoted) return { kind: 'static', name: quoted[2] };
	const tmpl = stmt.match(/\.setProperty\s*\(\s*`([^`]*)`/);
	if (tmpl) {
		if (/\$\{/.test(tmpl[1])) return { kind: 'dynamic', name: tmpl[1] };
		return { kind: 'static', name: tmpl[1] };
	}
	const expr = stmt.match(/\.setProperty\s*\(\s*([^,)'"`]+)\s*,/);
	if (expr) return { kind: 'dynamic', name: expr[1].trim() };
	return { kind: 'none', name: '' };
}

function isSetPropertyEdge(stmt: string): boolean {
	const arg = setPropertyArg(stmt);
	if (arg.kind === 'none') return false;
	if (arg.kind === 'dynamic') return true;
	if (new RegExp(String.raw`^${SET_PROP}$`, 'i').test(arg.name)) return true;
	if (arg.name.startsWith('--')) return true;
	return false;
}

function cssPropertyName(stmt: string): string | null {
	const setArg = setPropertyArg(stmt);
	if (setArg.kind === 'static' && new RegExp(String.raw`^${SET_PROP}$`, 'i').test(setArg.name)) {
		return setArg.name;
	}
	if (setArg.kind === 'dynamic' || (setArg.kind === 'static' && setArg.name.startsWith('--'))) {
		return 'setProperty';
	}
	const styleDir = stmt.match(/\bstyle\s*:\s*((?:border|outline|box-shadow|stroke)[a-z-]*)/i);
	if (styleDir) return `style:${styleDir[1]}`;
	const styleJs = stmt.match(/\bstyle\s*\.\s*([A-Za-z]+)/);
	if (styleJs) return `style.${styleJs[1]}`;
	const css = stmt.match(new RegExp(String.raw`\b(${CSS_PROP})\s*:`, 'i'));
	if (css) return css[1];
	if (/\bstroke\s*=/i.test(stmt)) return 'stroke';
	return null;
}

function unoPropertiesForToken(attr: string, classTok: string, alias: string): string[] {
	const bare = unoBare(classTok);
	const dir = 't|b|l|r|x|y|s|e|inline|block|start|end';
	const combined = bare.match(
		new RegExp(
			String.raw`^(border|outline|ring|divide|shadow)-(${dir})-(?:${escapeRegExp(alias)})(?:/\d+)?$`,
			'i'
		)
	);
	if (combined) return [`${combined[1]}-${combined[2]}`];
	const colorOnly = bare.match(
		new RegExp(
			String.raw`^(border|outline|ring|divide|shadow)-(?:${escapeRegExp(alias)})(?:/\d+)?$`,
			'i'
		)
	);
	if (colorOnly) {
		const kind = colorOnly[1].toLowerCase();
		if (kind === 'border') {
			const dirs = [...attr.matchAll(new RegExp(String.raw`\bborder-(${dir})\b`, 'gi'))].map(
				(item) => `border-${item[1]}`
			);
			const unique = [...new Set(dirs)];
			if (unique.length) return unique;
			return ['border'];
		}
		if (kind === 'divide') {
			const dirs = [...attr.matchAll(/\bdivide-([xy])\b/gi)].map((item) => `divide-${item[1]}`);
			const unique = [...new Set(dirs)];
			if (unique.length) return unique;
			return ['divide'];
		}
		return [kind];
	}
	if (/^(?:border|outline|ring|divide|shadow)-\[/.test(bare)) {
		const kind = bare.match(/^(border|outline|ring|divide|shadow)/i);
		return [kind ? kind[1].toLowerCase() : 'border'];
	}
	if (/^border-/.test(bare) || /\bborder-/.test(attr)) return ['border'];
	if (/^ring-/.test(bare)) return ['ring'];
	if (/^outline-/.test(bare)) return ['outline'];
	if (/^divide-/.test(bare)) return ['divide'];
	return [bare || 'border'];
}

function occurrenceHits(
	blanked: string,
	index: number,
	alias: string,
	rel: string
): Array<{ element: string; line: number; property: string; token: string }> {
	const line = blanked.slice(0, index).split('\n').length;
	const stmt = statementBefore(blanked, index) + statementAfter(blanked, index);
	const classTok = classTokenAt(blanked, index);
	const element = nearestElement(blanked, index) || (rel.endsWith('.ts') ? 'ts' : '');
	if (isUnoEdgeClass(classTok)) {
		const attr = classAttributeAt(blanked, index) ?? classTok;
		return unoPropertiesForToken(attr, classTok, alias).map((property) => ({
			element,
			line,
			property,
			token: alias
		}));
	}
	const property = cssPropertyName(stmt) ?? classTok ?? alias;
	return [{ element, line, property, token: alias }];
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
	const forScan = rel.endsWith('.svelte') ? maskSvelteTemplateText(source) : source;
	const blanked = blankComments(forScan);
	const names = [
		...new Set([
			...TOKEN_NAMES,
			...aliasNames,
			...collectIndirectAliases(source, [...TOKEN_NAMES, ...aliasNames])
		])
	].sort((a, b) => b.length - a.length);
	const failures: string[] = [];
	const slots = allowlist
		.filter((item) => item.file === rel)
		.map((item) => ({ item, taken: false }));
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
			for (const hit of occurrenceHits(blanked, match.index, name, rel)) {
				const slot = slots.find(
					(entry) =>
						!entry.taken &&
						entry.item.element === hit.element &&
						entry.item.line === hit.line &&
						entry.item.property === hit.property &&
						entry.item.token === hit.token
				);
				if (slot) {
					slot.taken = true;
					continue;
				}
				failures.push(
					`${rel}:${hit.line}: uso de \`${name}\` em borda/outline/ring ` +
						`(<${hit.element}> ${hit.property}). ` +
						`Use \`outline\` para borda funcional (input, button, chip, focus); ` +
						`usos decorativos devem estar na DECORATIVE_ALLOWLIST ` +
						`(arquivo + elemento + linha + propriedade + token). ` +
						`Trecho: ${lineText.trim().slice(0, 120)}`
				);
			}
		}
	}
	for (const slot of slots) {
		if (slot.taken) continue;
		failures.push(
			`${slot.item.file}:${slot.item.line}: exceção órfã na DECORATIVE_ALLOWLIST: ` +
				`não há <${slot.item.element}> com \`${slot.item.property}\` + \`${slot.item.token}\` nessa linha. ` +
				`Remova ou atualize a exceção.`
		);
	}
	return failures;
}

/** M1: órfã se o arquivo da exceção não está no conjunto varrido. */
export function allowlistMissingFiles(
	allowlist: readonly AllowlistEntry[],
	scanned: readonly string[]
): string[] {
	const set = new Set(scanned);
	return allowlist
		.filter((entry) => !set.has(entry.file))
		.map(
			(entry) =>
				`${entry.file}:${entry.line}: exceção órfã na DECORATIVE_ALLOWLIST: ` +
				`arquivo \`${entry.file}\` não existe ou está fora do conjunto varrido ` +
				`(src/**/*.{svelte,css,ts} + uno.config.ts). Remova ou atualize a exceção.`
		);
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
		const scanned = files.map((file) => repoPath(file));
		const failures = [
			...forbiddenAliasMappings(unoSource),
			...files.flatMap((file) => scanSource(readFileSync(file, 'utf8'), file, aliasNames)),
			...allowlistMissingFiles(DECORATIVE_ALLOWLIST, scanned)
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
		expect(self).toContain('element:');
		expect(self).toContain('property:');
		expect(self).toContain('token:');
		expect(self).toContain('linha do TOKEN');
		expect(self).toContain('element` é o seletor');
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
	it('não aponta ThemeToggle: --rule mapeia outline, não outline-variant', () => {
		const file = join(root, 'src/lib/components/studio/ThemeToggle.svelte');
		const hits = scanSource(
			readFileSync(file, 'utf8'),
			'src/lib/components/studio/ThemeToggle.svelte',
			['outline-variant']
		);
		expect(hits).toEqual([]);
		const css = readFileSync(join(root, 'src/app.css'), 'utf8');
		expect(css).toMatch(/--rule:\s*var\(--md-sys-color-outline\)/);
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

function allow(partial: Omit<AllowlistEntry, 'reason'> & { reason?: string }): AllowlistEntry {
	return { reason: 'divisor de seção', ...partial };
}

describe('L1 allowlist arquivo+elemento+linha+propriedade (T3)', () => {
	const file = 'src/routes/app/+page.svelte';
	const aliases = ['outline-variant'];

	it('border-t na lista não libera border-b na mesma classe', () => {
		const src = '<hr class="border-t border-b border-outline-variant" />\n';
		const hits = scanSource(src, file, aliases, [
			allow({ file, element: 'hr', line: 1, property: 'border-t', token: 'outline-variant' })
		]);
		expect(hits.join('\n')).toMatch(/<hr> border-b/);
		expect(hits.some((item) => /<hr> border-t/.test(item))).toBe(false);
		expect(hits.join('\n')).not.toContain('órfã');
	});

	it('border-t num <button> do mesmo arquivo não entra na exceção do <hr>', () => {
		const src =
			'<hr class="border-t border-outline-variant" />\n' +
			'<button class="border-t border-outline-variant">x</button>\n';
		const hits = scanSource(src, file, aliases, [
			allow({ file, element: 'hr', line: 1, property: 'border-t', token: 'outline-variant' })
		]);
		expect(hits.join('\n')).toMatch(/<button> border-t/);
		expect(hits.some((item) => /<hr> border-t/.test(item))).toBe(false);
	});

	it('exceção válida (arquivo+elemento+linha+propriedade+token) passa', () => {
		const src = '<hr class="border-t border-outline-variant" />\n';
		const hits = scanSource(src, file, aliases, [
			allow({ file, element: 'hr', line: 1, property: 'border-t', token: 'outline-variant' })
		]);
		expect(hits).toEqual([]);
	});

	it('exceção órfã (alvo não existe mais) falha com mensagem clara', () => {
		const src = '<p class="text-ink">sem divisor</p>\n';
		const hits = scanSource(src, file, aliases, [
			allow({
				file,
				element: 'hr',
				line: 12,
				property: 'border-t',
				token: 'outline-variant',
				reason: 'divisor removido'
			})
		]);
		expect(hits.join('\n')).toContain('exceção órfã na DECORATIVE_ALLOWLIST');
		expect(hits.join('\n')).toContain('<hr>');
		expect(hits.join('\n')).toContain('border-t');
		expect(hits.join('\n')).toContain('outline-variant');
		expect(hits.join('\n')).toContain('Remova ou atualize a exceção');
	});
});

describe('L2 box-shadow anel de foco vs elevação', () => {
	const token = '--md-sys-color-outline-variant';
	const aliases = ['outline-variant'];

	it('anel de foco (spread sem blur, ou :focus/:focus-visible) falha', () => {
		const spread = scanSource(
			`.x { box-shadow: 0 0 0 2px var(${token}); }\n`,
			'src/app.css',
			aliases
		);
		expect(spread.join('\n')).toContain('box-shadow');
		const focus = scanSource(
			`:focus-visible { box-shadow: 0 1px 2px var(${token}); }\n`,
			'src/app.css',
			aliases
		);
		expect(focus.length).toBeGreaterThan(0);
		const uno = scanSource(
			`<button class="focus-visible:shadow-[0_0_0_2px_var(${token})]">ok</button>\n`,
			'src/lib/components/Chip.svelte',
			aliases
		);
		expect(uno.length).toBeGreaterThan(0);
	});

	it('elevação decorativa (Y ≠ 0, ou blur sem spread) não conta como borda funcional', () => {
		const y = scanSource(
			`.card { box-shadow: 0 1px 3px var(${token}); }\n`,
			'src/app.css',
			aliases
		);
		expect(y).toEqual([]);
		const uno = scanSource(
			`<div class="shadow-[0_4px_8px_var(${token})]"></div>\n`,
			'src/lib/x.svelte',
			aliases
		);
		expect(uno).toEqual([]);
	});

	it('sombra ambígua (blur e spread) trata como anel; allowlist explícita passa', () => {
		const src = `.x { box-shadow: 0 0 2px 2px var(${token}); }\n`;
		const hits = scanSource(src, 'src/app.css', aliases);
		expect(hits.length).toBeGreaterThan(0);
		const allowed = scanSource(src, 'src/app.css', aliases, [
			allow({
				file: 'src/app.css',
				element: '.x',
				line: 1,
				property: 'box-shadow',
				token,
				reason: 'sombra ambígua (blur+spread); exceção explícita'
			})
		]);
		expect(allowed).toEqual([]);
	});
});

describe('L3 aliases só de theme.colors', () => {
	it('shortcuts do Uno não geram alias (border-secret passa; border-divider falha)', () => {
		const uno = `
		theme: { colors: { divider: 'var(--md-sys-color-outline-variant)', ink: 'var(--ink)' } },
		shortcuts: { secret: 'border-t border-outline-variant', 'border-secret': 'border-outline-variant' }
`;
		const parsed = aliasesFromUno(uno);
		expect(parsed.error).toBeUndefined();
		expect(parsed.aliases).toContain('divider');
		expect(parsed.aliases).toContain('outline-variant');
		expect(parsed.aliases).not.toContain('secret');
		expect(parsed.aliases).not.toContain('border-secret');

		const shortcut = scanSource(
			'<div class="border-secret"></div>\n',
			'src/lib/x.svelte',
			parsed.aliases
		);
		expect(shortcut).toEqual([]);
		const color = scanSource(
			'<div class="border-divider"></div>\n',
			'src/lib/x.svelte',
			parsed.aliases
		);
		expect(color.join('\n')).toContain('border-divider');
	});
});

describe('L4 ring-[color:var] e style.setProperty', () => {
	const token = '--md-sys-color-outline-variant';
	const aliases = ['outline-variant'];

	it('Uno com prefixo de tipo color: em ring/border/outline falha', () => {
		const ring = scanSource(
			`<button class="ring-[color:var(${token})]">ok</button>\n`,
			'src/lib/components/Chip.svelte',
			aliases
		);
		expect(ring.join('\n')).toContain('ring-[');
		const border = scanSource(
			`<button class="border-[color:var(${token})]">ok</button>\n`,
			'src/lib/components/Chip.svelte',
			aliases
		);
		expect(border.length).toBeGreaterThan(0);
		const outline = scanSource(
			`<button class="outline-[color:var(${token})]">ok</button>\n`,
			'src/lib/components/Chip.svelte',
			aliases
		);
		expect(outline.length).toBeGreaterThan(0);
		const fill = scanSource(
			`<p class="bg-[color:var(${token})]">ok</p>\n`,
			'src/lib/components/Chip.svelte',
			aliases
		);
		expect(fill).toEqual([]);
	});

	it('style.setProperty de border-color / outline / stroke em TS falha', () => {
		const border = scanSource(
			`el.style.setProperty('border-color', 'var(${token})');\n`,
			'src/lib/theme/apply.ts',
			aliases
		);
		expect(border.join('\n')).toContain('border-color');
		const outline = scanSource(
			`el.style.setProperty('outline', '2px solid var(${token})');\n`,
			'src/lib/theme/apply.ts',
			aliases
		);
		expect(outline.length).toBeGreaterThan(0);
		const stroke = scanSource(
			`el.style.setProperty('stroke', 'var(${token})');\n`,
			'src/lib/theme/apply.ts',
			aliases
		);
		expect(stroke.length).toBeGreaterThan(0);
		const color = scanSource(
			`el.style.setProperty('color', 'var(${token})');\n`,
			'src/lib/theme/apply.ts',
			aliases
		);
		expect(color).toEqual([]);
	});
});

describe('L5 texto corrido em .svelte', () => {
	const token = '--md-sys-color-outline-variant';
	const aliases = ['outline-variant'];

	it('não analisa texto do conteúdo; class/style, <style> e expressões continuam', () => {
		const prose = scanSource(
			'<p>O token outline-variant é só decorativo; não use em border.</p>\n',
			'src/routes/+page.svelte',
			aliases
		);
		expect(prose).toEqual([]);
		const classAttr = scanSource(
			'<p class="border-outline-variant">texto outline-variant</p>\n',
			'src/routes/+page.svelte',
			aliases
		);
		expect(classAttr.length).toBeGreaterThan(0);
		const styleAttr = scanSource(
			`<hr style="border-color: var(${token})" />\n`,
			'src/lib/x.svelte',
			aliases
		);
		expect(styleAttr.length).toBeGreaterThan(0);
		const styleBlock = scanSource(
			`<p>texto outline-variant</p>\n<style>hr { border-color: var(${token}); }</style>\n`,
			'src/lib/x.svelte',
			aliases
		);
		expect(styleBlock.join('\n')).toContain('border-color');
		const expr = scanSource(
			'<div class={cond ? "border-outline-variant" : "border-outline"}></div>\n',
			'src/lib/x.svelte',
			aliases
		);
		expect(expr.length).toBeGreaterThan(0);
	});
});

describe('M1 órfãs na lista inteira', () => {
	const scanned = collectFiles()
		.filter((file) => !SKIP_FILES.has(repoPath(file)))
		.map((file) => repoPath(file));

	it('exceção para arquivo inexistente ou fora do conjunto varrido falha', () => {
		const missing = allowlistMissingFiles(
			[
				allow({
					file: 'src/routes/gone/+page.svelte',
					element: 'hr',
					line: 4,
					property: 'border-t',
					token: 'outline-variant'
				})
			],
			scanned
		);
		expect(missing.join('\n')).toContain('exceção órfã na DECORATIVE_ALLOWLIST');
		expect(missing.join('\n')).toContain('src/routes/gone/+page.svelte');
		expect(missing.join('\n')).toContain('não existe ou está fora do conjunto varrido');
		expect(missing.join('\n')).toContain('Remova ou atualize a exceção');

		const skipped = allowlistMissingFiles(
			[
				allow({
					file: 'src/lib/theme/m3-tokens.generated.css',
					element: ':root',
					line: 1,
					property: 'border',
					token: 'outline-variant'
				})
			],
			scanned
		);
		expect(skipped.join('\n')).toContain('src/lib/theme/m3-tokens.generated.css');
		expect(skipped.join('\n')).toContain('fora do conjunto varrido');

		const inScan = allowlistMissingFiles(
			[
				allow({
					file: 'src/app.css',
					element: '.x',
					line: 1,
					property: 'box-shadow',
					token: '--md-sys-color-outline-variant'
				})
			],
			scanned
		);
		expect(inScan).toEqual([]);
	});
});

describe('M2 box-shadow por camada', () => {
	const token = '--md-sys-color-outline-variant';
	const aliases = ['outline-variant'];

	it('anel na 2ª camada falha mesmo com elevação na 1ª', () => {
		const css = scanSource(
			`.x { box-shadow: 0 1px 2px rgb(0 0 0 / 0.2), 0 0 0 2px var(${token}); }\n`,
			'src/app.css',
			aliases
		);
		expect(css.join('\n')).toContain('box-shadow');
		const uno = scanSource(
			`<div class="shadow-[0_1px_2px_rgb(0_0_0/.2),0_0_0_2px_var(${token})]"></div>\n`,
			'src/lib/x.svelte',
			aliases
		);
		expect(uno.length).toBeGreaterThan(0);
		const onlyElevation = scanSource(
			`.x { box-shadow: 0 1px 2px var(${token}), 0 4px 8px rgb(0 0 0 / 0.2); }\n`,
			'src/app.css',
			aliases
		);
		expect(onlyElevation).toEqual([]);
	});
});

describe('M4 uma exceção = uma ocorrência', () => {
	const file = 'src/routes/app/+page.svelte';
	const aliases = ['outline-variant'];
	const src =
		'<hr class="border-t border-outline-variant" /><hr class="border-t border-outline-variant" />\n';
	const one = allow({
		file,
		element: 'hr',
		line: 1,
		property: 'border-t',
		token: 'outline-variant'
	});

	it('dois <hr> idênticos na mesma linha exigem duas entradas', () => {
		const single = scanSource(src, file, aliases, [one]);
		expect(single.join('\n')).toMatch(/<hr> border-t/);
		expect(single.filter((item) => /<hr> border-t/.test(item))).toHaveLength(1);
		const both = scanSource(src, file, aliases, [one, { ...one }]);
		expect(both).toEqual([]);
	});
});

describe('M5 setProperty dinâmico', () => {
	const token = '--md-sys-color-outline-variant';
	const aliases = ['outline-variant'];
	const file = 'src/lib/theme/apply.ts';

	it('nome estático em template conta; dinâmico/variável/--custom é suspeito', () => {
		const staticTmpl = scanSource(
			`el.style.setProperty(\`border-color\`, 'var(${token})');\n`,
			file,
			aliases
		);
		expect(staticTmpl.join('\n')).toContain('border-color');
		const staticColor = scanSource(
			`el.style.setProperty(\`color\`, 'var(${token})');\n`,
			file,
			aliases
		);
		expect(staticColor).toEqual([]);
		const dynTmpl = scanSource(
			`el.style.setProperty(\`border-\${side}-color\`, 'var(${token})');\n`,
			file,
			aliases
		);
		expect(dynTmpl.join('\n')).toContain('setProperty');
		const dynVar = scanSource(`el.style.setProperty(prop, 'var(${token})');\n`, file, aliases);
		expect(dynVar.join('\n')).toContain('setProperty');
		const custom = scanSource(`el.style.setProperty('--edge', 'var(${token})');\n`, file, aliases);
		expect(custom.join('\n')).toContain('setProperty');
		const dynSrc = `el.style.setProperty(\`border-\${side}-color\`, 'var(${token})');\n`;
		const allowed = scanSource(dynSrc, file, aliases, [
			allow({
				file,
				element: 'ts',
				line: 1,
				property: 'setProperty',
				token,
				reason: 'setProperty com nome dinâmico (suspeito)'
			})
		]);
		expect(allowed).toEqual([]);
	});
});
