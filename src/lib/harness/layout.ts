/** Integer-px harness cell box. At 1280×800 this matches the old 4-column 1fr (264px). */
export const HARNESS_CELL_WIDTH_PX = 264;
export const HARNESS_CELL_GAP_PX = 16;
export const HARNESS_CELL_PADDING_PX = 14;
export const HARNESS_CELL_INNER_GAP_PX = 10;
export const HARNESS_CELL_MIN_HEIGHT_PX = 128;
export const HARNESS_SECTION_GAP_PX = 40;
export const HARNESS_PAGE_WIDTH_PX = 1152;
export const HARNESS_PAGE_PAD_X_PX = 24;
export const HARNESS_PAGE_PAD_Y_PX = 32;
export const HARNESS_LINE_HEIGHT_PX = 24;
export const HARNESS_TITLE_SIZE_PX = 20;
export const HARNESS_TITLE_LINE_PX = 24;
export const HARNESS_META_SIZE_PX = 13;
export const HARNESS_META_LINE_PX = 16;
export const HARNESS_CAPTION_SIZE_PX = 11;
export const HARNESS_CAPTION_LINE_PX = 16;
export const HARNESS_BODY_MIN_HEIGHT_PX = 64;

export type IntegerBox = {
	x: number;
	y: number;
	width: number;
	height: number;
};

export type SidesBox = {
	left: number;
	top: number;
	right: number;
	bottom: number;
};

export type OverflowSide = 'left' | 'top' | 'right' | 'bottom';

export function isIntegerNumber(value: number): boolean {
	return Number.isInteger(value);
}

export function rectHasFraction(box: IntegerBox): boolean {
	return (
		!isIntegerNumber(box.x) ||
		!isIntegerNumber(box.y) ||
		!isIntegerNumber(box.width) ||
		!isIntegerNumber(box.height)
	);
}

export function fractionalRectKeys(box: IntegerBox): (keyof IntegerBox)[] {
	return (['x', 'y', 'width', 'height'] as const).filter((key) => !isIntegerNumber(box[key]));
}

export function overflowSides(cell: SidesBox, content: SidesBox, tolerance = 1): OverflowSide[] {
	const sides: OverflowSide[] = [];
	if (content.left < cell.left - tolerance) sides.push('left');
	if (content.top < cell.top - tolerance) sides.push('top');
	if (content.right > cell.right + tolerance) sides.push('right');
	if (content.bottom > cell.bottom + tolerance) sides.push('bottom');
	return sides;
}

export function unionSides(boxes: readonly SidesBox[]): SidesBox | null {
	if (boxes.length === 0) return null;
	return {
		left: Math.min(...boxes.map((box) => box.left)),
		top: Math.min(...boxes.map((box) => box.top)),
		right: Math.max(...boxes.map((box) => box.right)),
		bottom: Math.max(...boxes.map((box) => box.bottom))
	};
}

/**
 * Unprocessed CSS: Svelte/lightningcss strips `round()` / `calc-size()` from
 * component `<style>` (and `{@html}` trips svelte/no-at-html-tags).
 */
export const HARNESS_INTEGER_HEIGHT_CSS =
	'.harness-section__cells{align-items:start}.harness-cell{height:calc-size(auto,round(nearest,size,1px))}';

/** Inject the integer-height rule into `doc.head` once. No-op without a document. */
export function installHarnessIntegerHeightCss(doc?: Document): void {
	const target = doc ?? (typeof document === 'undefined' ? undefined : document);
	if (!target) return;
	if (target.querySelector('style[data-harness-integer-height]')) return;
	const style = target.createElement('style');
	style.dataset.harnessIntegerHeight = '';
	style.textContent = HARNESS_INTEGER_HEIGHT_CSS;
	target.head.appendChild(style);
}

/** Snap an element's used size/position to integer CSS pixels. Returns true if it wrote styles. */
export function snapElementToIntegerRect(el: HTMLElement): boolean {
	const before = el.getBoundingClientRect();
	const box: IntegerBox = {
		x: before.x,
		y: before.y,
		width: before.width,
		height: before.height
	};
	if (!rectHasFraction(box)) {
		delete el.dataset.harnessSnapCorrected;
		return false;
	}

	const x = Math.round(before.x);
	const y = Math.round(before.y);
	const width = Math.round(before.width);
	const height = Math.round(before.height);
	el.style.boxSizing = 'border-box';
	el.style.width = `${width}px`;
	el.style.height = `${height}px`;
	const after = el.getBoundingClientRect();
	const dx = x - after.x;
	const dy = y - after.y;
	if (dx !== 0 || dy !== 0) {
		el.style.transform = `translate(${dx}px, ${dy}px)`;
	}
	el.dataset.harnessSnapCorrected = '1';
	el.dataset.harnessSnapBefore = `${box.x},${box.y},${box.width},${box.height}`;
	return true;
}

/** Apply snap to every harness cell and return how many needed a correction. */
export function snapHarnessCellRects(root: ParentNode): number {
	let corrections = 0;
	for (const el of root.querySelectorAll<HTMLElement>('[data-harness-cell]')) {
		if (snapElementToIntegerRect(el)) corrections += 1;
	}
	return corrections;
}
