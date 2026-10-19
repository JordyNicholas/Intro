import { readdirSync, readFileSync } from 'node:fs';
import { extname, join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(import.meta.dirname, '../../..');

/**
 * R10: `--md-sys-color-outline-variant` (e alias equivalente) é SOMENTE
 * decorativo (divisores). Borda funcional (border/outline/ring de input,
 * button, chip, :focus) usa `--md-sys-color-outline`.
 *
 * Allowlist explícita de usos DECORATIVOS. Hoje o CSS gerado não é importado
 * (U-F2-2): a lista no app está vazia e o teste deve passar. Quando U-F2-2
 * criar aliases, cada divisor precisa entrar aqui; qualquer borda de controle
 * sem allowlist falha.
 */
const DECORATIVE_ALLOWLIST: ReadonlyArray<{
	file: string;
	match: string;
	reason: string;
}> = [
	// Nenhum uso no app ainda (CSS gerado não importado). Exemplos futuros:
	// {
	// 	file: 'src/routes/app/+page.svelte',
	// 	match: 'border-t border-divider/70',
	// 	reason: 'separador de seção (WCAG 1.4.11 isento)'
	// }
];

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

const EDGE = '(?:border|outline|ring|divide)';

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

function aliasesFromUno(unoSource: string): string[] {
	const aliases = new Set<string>(['outline-variant']);
	const colorsBlock = unoSource.match(/colors:\s*\{([\s\S]*?)\n\t\t\}/);
	if (!colorsBlock) return [...aliases];
	for (const match of colorsBlock[1].matchAll(/(['"]?)([A-Za-z0-9-]+)\1:\s*['`]([^'`]*?)['`]/g)) {
		const [, , key, value] = match;
		if (/outline-variant/i.test(value) || /md-sys-color-outline-variant/i.test(value)) {
			aliases.add(key);
		}
	}
	return [...aliases];
}

function forbiddenAliasMappings(unoSource: string): string[] {
	const failures: string[] = [];
	const colorsBlock = unoSource.match(/colors:\s*\{([\s\S]*?)\n\t\t\}/);
	if (!colorsBlock) return failures;
	for (const match of colorsBlock[1].matchAll(/(['"]?)([A-Za-z0-9-]+)\1:\s*['`]([^'`]*?)['`]/g)) {
		const [, , key, value] = match;
		if (!/outline-variant/i.test(value) && !/md-sys-color-outline-variant/i.test(value)) {
			continue;
		}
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
	const after = blanked.slice(index, index + 80);
	return /^--md-sys-color-outline-variant\s*:/.test(after);
}

/** `'outline-variant':` / `"outline-variant"` — nome de papel, não borda. */
function isQuotedIdentifier(blanked: string, index: number, name: string): boolean {
	const before = blanked.slice(Math.max(0, index - 1), index);
	const after = blanked.slice(index + name.length, index + name.length + 1);
	return /['"]/.test(before) && /['"]/.test(after);
}

function isEdgeUse(blanked: string, index: number, alias: string): boolean {
	const start = Math.max(0, index - 160);
	const before = blanked.slice(start, index);
	const lastBreak = Math.max(
		before.lastIndexOf(';'),
		before.lastIndexOf('{'),
		before.lastIndexOf('}'),
		before.lastIndexOf(',')
	);
	const stmt = before.slice(lastBreak + 1);
	if (new RegExp(String.raw`\b${EDGE}(?:-[a-z0-9-]+)*\s*:`, 'i').test(stmt)) return true;
	const trimmed = before.replace(/[\s"'`]+$/g, '');
	const classPrefix = new RegExp(
		String.raw`${EDGE}(?:-(?:t|b|l|r|x|y|s|e|inline|block|start|end|color))*-(?:${escapeRegExp(alias)})$`,
		'i'
	);
	if (classPrefix.test(trimmed.split(/[\s"'`]/).pop() ?? '')) return true;
	if (new RegExp(String.raw`${EDGE}(?:-[a-z0-9-]+)*-\s*$`, 'i').test(before)) return true;
	return false;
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

export function scanSource(source: string, file: string, aliasNames: readonly string[]): string[] {
	const rel = file.includes('/') || file.includes('\\') ? repoPath(file) : file;
	const blanked = blankComments(source);
	const names = [...new Set([...TOKEN_NAMES, ...aliasNames])].sort((a, b) => b.length - a.length);
	const failures: string[] = [];
	for (const name of names) {
		const re = new RegExp(escapeRegExp(name), 'gi');
		let match: RegExpExecArray | null;
		while ((match = re.exec(blanked))) {
			if (isCustomPropertyDefinition(blanked, match.index)) continue;
			if (isQuotedIdentifier(blanked, match.index, match[0])) continue;
			if (!isEdgeUse(blanked, match.index, name)) continue;
			const line = blanked.slice(0, match.index).split('\n').length;
			const lineText = source.split('\n')[line - 1] ?? '';
			const allowed = DECORATIVE_ALLOWLIST.some(
				(item) => item.file === rel && lineText.includes(item.match)
			);
			if (allowed) continue;
			failures.push(
				`${rel}:${line}: uso de \`${name}\` em borda/outline/ring. ` +
					`Use \`outline\` para borda funcional (input, button, chip, focus); ` +
					`usos decorativos (divisores) devem estar na DECORATIVE_ALLOWLIST. ` +
					`Trecho: ${lineText.trim().slice(0, 120)}`
			);
		}
	}
	return failures;
}

describe('R10 outline-variant só decorativo', () => {
	const unoSource = readFileSync(join(root, 'uno.config.ts'), 'utf8');
	const aliasNames = aliasesFromUno(unoSource);

	it('varre src/**/*.{svelte,css,ts} e uno.config.ts; zero usos funcionais hoje', () => {
		const files = collectFiles().filter((file) => !SKIP_FILES.has(repoPath(file)));
		expect(files.some((file) => repoPath(file).endsWith('uno.config.ts'))).toBe(true);
		expect(files.some((file) => repoPath(file).includes('src/'))).toBe(true);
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
	});
});
