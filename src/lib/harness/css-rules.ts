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
