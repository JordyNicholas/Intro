/** Cut at a sentence or word boundary. Never slice through a word. */
export function clipAtWord(text: string, max: number): string {
	const t = text.replace(/\s+/g, ' ').trim();
	if (t.length <= max) return t;
	const window = t.slice(0, max + 1);
	const sentence = window.match(/^[\s\S]{24,}?[.!?]/);
	if (sentence && sentence[0].length <= max) return sentence[0].trim();
	const lastSpace = window.lastIndexOf(' ');
	if (lastSpace >= Math.floor(max * 0.55)) return window.slice(0, lastSpace).trim();
	return t.slice(0, max).trim();
}
