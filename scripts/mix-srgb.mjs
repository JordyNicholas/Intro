/**
 * Mistura sRGB (mesmo modelo do `color-mix(in srgb, A p%, B)`).
 * Sem MCU — o teste de fallback importa daqui; o gerador reexporta.
 */

/**
 * @param {string} hex
 * @returns {{ r: number, g: number, b: number }}
 */
export function parseRgb(hex) {
	const h = hex.replace('#', '');
	return {
		r: Number.parseInt(h.slice(0, 2), 16),
		g: Number.parseInt(h.slice(2, 4), 16),
		b: Number.parseInt(h.slice(4, 6), 16)
	};
}

/**
 * @param {string} fgHex
 * @param {number} percentFg
 * @param {string} bgHex
 * @returns {string}
 */
export function mixSrgbHex(fgHex, percentFg, bgHex) {
	const fg = parseRgb(fgHex);
	const bg = parseRgb(bgHex);
	const p = percentFg / 100;
	/** @param {number} a @param {number} b */
	const ch = (a, b) => Math.round(a * p + b * (1 - p));
	/** @param {number} n */
	const toHex = (n) => n.toString(16).padStart(2, '0');
	return `#${toHex(ch(fg.r, bg.r))}${toHex(ch(fg.g, bg.g))}${toHex(ch(fg.b, bg.b))}`;
}
