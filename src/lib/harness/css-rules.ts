/** Tiny CSS reader for harness parity tests — not a full parser. */

export function stripCssComments(css: string): string {
	return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

export function parseDeclarations(body: string): Record<string, string> {
	const decls: Record<string, string> = {};
	for (const part of stripCssComments(body).split(';')) {
		const idx = part.indexOf(':');
		if (idx < 0) continue;
		const prop = part.slice(0, idx).trim();
		const value = part.slice(idx + 1).trim();
		if (prop && value) decls[prop] = value;
	}
	return decls;
}

export type CssRule = {
	selectors: string[];
	decls: Record<string, string>;
};

export function cssRules(css: string): CssRule[] {
	const stripped = stripCssComments(css);
	const rules: CssRule[] = [];
	let i = 0;
	while (i < stripped.length) {
		const open = stripped.indexOf('{', i);
		if (open < 0) break;
		const header = stripped.slice(i, open).trim();
		let depth = 1;
		let j = open + 1;
		while (j < stripped.length && depth > 0) {
			if (stripped[j] === '{') depth++;
			else if (stripped[j] === '}') depth--;
			j++;
		}
		const body = stripped.slice(open + 1, j - 1);
		if (header.startsWith('@')) {
			if (/^@(?:media|supports|layer|container)\b/.test(header)) {
				rules.push(...cssRules(body));
			}
		} else if (header) {
			rules.push({
				selectors: header.split(',').map((sel) => sel.replace(/\s+/g, ' ').trim()),
				decls: parseDeclarations(body)
			});
		}
		i = j;
	}
	return rules;
}

export function declarationsForSelector(css: string, selector: string): Record<string, string> {
	const wanted = selector.replace(/\s+/g, ' ').trim();
	for (const rule of cssRules(css)) {
		if (rule.selectors.includes(wanted)) return rule.decls;
	}
	throw new Error(`no CSS rule for ${selector}`);
}

const MEASURE_PROPS = new Set([
	'width',
	'height',
	'min-width',
	'min-height',
	'max-width',
	'max-height',
	'margin',
	'margin-top',
	'margin-right',
	'margin-bottom',
	'margin-left',
	'padding',
	'padding-top',
	'padding-right',
	'padding-bottom',
	'padding-left',
	'gap',
	'row-gap',
	'column-gap',
	'top',
	'right',
	'bottom',
	'left',
	'inset',
	'font-size',
	'line-height',
	'letter-spacing',
	'word-spacing',
	'outline',
	'outline-width',
	'outline-offset',
	'border',
	'border-width',
	'border-top-width',
	'border-right-width',
	'border-bottom-width',
	'border-left-width',
	'border-radius',
	'flex-basis',
	'grid-template-columns',
	'grid-template-rows',
	'grid-auto-rows',
	'grid-auto-columns',
	'box-shadow',
	'translate'
]);

function stripColorFunctions(value: string): string {
	let out = value;
	let prev = '';
	while (out !== prev) {
		prev = out;
		out = out.replace(/color-mix\((?:[^()]|\([^()]*\))*\)/g, '');
	}
	return out
		.replace(/rgba?\([^)]*\)/g, '')
		.replace(/hsla?\([^)]*\)/g, '')
		.replace(/#[0-9a-fA-F]{3,8}\b/g, '');
}

function isMeasureProp(prop: string, value: string): boolean {
	if (MEASURE_PROPS.has(prop)) return true;
	return prop.startsWith('--') && /(?:px|rem|em|%)/i.test(value);
}

function measureIssue(prop: string, value: string): string | null {
	const cleaned = stripColorFunctions(value)
		.replace(/!important/g, '')
		.trim();
	if (/\d*\.?\d+rem\b/.test(cleaned)) return 'rem';
	if (/\d*\.?\d+em\b/.test(cleaned)) return 'em';
	if (/\d*\.?\d+%/.test(cleaned)) return '%';
	if (/\d*\.\d+px\b/.test(cleaned)) return 'fractional px';
	if (prop === 'line-height' && /^(?:\d+\.\d+|\.\d+)$/.test(cleaned))
		return 'fractional line-height';
	return null;
}

/** Fail if a harness stylesheet uses rem/em/% or a fractional length. */
export function forbiddenHarnessMeasures(css: string): string[] {
	const issues: string[] = [];
	for (const rule of cssRules(css)) {
		for (const [prop, value] of Object.entries(rule.decls)) {
			if (!isMeasureProp(prop, value)) continue;
			if (isAppBodyFontReset(rule.selectors, prop, value)) continue;
			const why = measureIssue(prop, value);
			if (why) {
				issues.push(`${rule.selectors.join(', ')} { ${prop}: ${value} } (${why})`);
			}
		}
	}
	return issues;
}

const FORBIDDEN_HARNESS_ATTR = /\[data-harness-(?:state|component)\b/;
const HARNESS_CLASS = /\.harness-[\w-]+/;

/** Copy of `body` in app.css — allowed only on `.harness-cell__body`. */
export const HARNESS_BODY_FONT_RESET = {
	'line-height': '1.55',
	'letter-spacing': '0.005em'
} as const;

function isAppBodyFontReset(selectors: string[], prop: string, value: string): boolean {
	if (!selectors.every((sel) => sel.replace(/\s+/g, ' ').trim() === '.harness-cell__body')) {
		return false;
	}
	return (HARNESS_BODY_FONT_RESET as Record<string, string>)[prop] === value;
}

/**
 * Split a single CSS selector into compounds and combinators.
 * Depth-aware so `:not()` / `[attr=…]` stay inside a compound.
 */
export function splitCssSelector(selector: string): {
	compounds: string[];
	combinators: string[];
} {
	const compounds: string[] = [];
	const combinators: string[] = [];
	let current = '';
	let depth = 0;
	const flush = () => {
		const piece = current.replace(/\s+/g, ' ').trim();
		if (piece) compounds.push(piece);
		current = '';
	};
	for (let i = 0; i < selector.length; i++) {
		const ch = selector[i] ?? '';
		if (ch === '(' || ch === '[') {
			depth++;
			current += ch;
			continue;
		}
		if (ch === ')' || ch === ']') {
			depth = Math.max(0, depth - 1);
			current += ch;
			continue;
		}
		if (depth === 0 && (ch === '>' || ch === '+' || ch === '~')) {
			flush();
			combinators.push(ch);
			while (selector[i + 1] === ' ') i++;
			continue;
		}
		if (depth === 0 && ch === ' ') {
			while (selector[i + 1] === ' ') i++;
			const next = selector[i + 1] ?? '';
			if (next === '>' || next === '+' || next === '~') continue;
			flush();
			combinators.push(' ');
			continue;
		}
		current += ch;
	}
	flush();
	return { compounds, combinators };
}

export function isHarnessClassCompound(compound: string): boolean {
	return HARNESS_CLASS.test(compound);
}

function compoundIsUniversal(compound: string): boolean {
	const bare = compound.replace(/::[\w-]+(?:\([^)]*\))?/g, '').trim();
	return bare === '*' || /^\*(?:$|[:.[#\s[])/.test(bare);
}

/**
 * Allowlist: the subject must carry a `.harness-*` class, and the selector
 * must not use `[data-harness-state|component]` or a universal `*`.
 */
export function isApprovedHarnessSelector(selector: string): boolean {
	const cleaned = selector.replace(/::[\w-]+(?:\([^)]*\))?/g, '').trim();
	if (!cleaned) return false;
	if (FORBIDDEN_HARNESS_ATTR.test(cleaned)) return false;
	const { compounds } = splitCssSelector(cleaned);
	if (compounds.length === 0) return false;
	if (compounds.some(compoundIsUniversal)) return false;
	const subject = compounds[compounds.length - 1] ?? '';
	return isHarnessClassCompound(subject);
}

export function unapprovedHarnessSelectors(css: string): string[] {
	return cssRules(css).flatMap((rule) =>
		rule.selectors.filter((sel) => !isApprovedHarnessSelector(sel))
	);
}
