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
			if (header.startsWith('@media') || header.startsWith('@supports')) {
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
			const why = measureIssue(prop, value);
			if (why) {
				issues.push(`${rule.selectors.join(', ')} { ${prop}: ${value} } (${why})`);
			}
		}
	}
	return issues;
}
