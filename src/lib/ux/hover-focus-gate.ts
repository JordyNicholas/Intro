/** Pause while hover or focus-within is true; resume only when both are false. */

function containsTarget(root: EventTarget | null, next: EventTarget | null): boolean {
	if (!root || next == null || typeof root !== 'object' || !('contains' in root)) return false;
	const contains = (root as { contains?: unknown }).contains;
	return typeof contains === 'function' && Boolean(contains.call(root, next));
}

export type HoverFocusGate = {
	get hover(): boolean;
	get focusWithin(): boolean;
	get paused(): boolean;
	mouseenter(): void;
	mouseleave(): void;
	focusin(): void;
	focusout(event: FocusEvent): void;
};

export function createHoverFocusGate(onChange: (paused: boolean) => void): HoverFocusGate {
	let hover = false;
	let focusWithin = false;
	let paused = false;

	function sync() {
		const next = hover || focusWithin;
		if (next === paused) return;
		paused = next;
		onChange(paused);
	}

	return {
		get hover() {
			return hover;
		},
		get focusWithin() {
			return focusWithin;
		},
		get paused() {
			return paused;
		},
		mouseenter() {
			hover = true;
			sync();
		},
		mouseleave() {
			hover = false;
			sync();
		},
		focusin() {
			focusWithin = true;
			sync();
		},
		focusout(event: FocusEvent) {
			const root = event.currentTarget;
			const next = event.relatedTarget;
			if (containsTarget(root, next)) return;
			focusWithin = false;
			sync();
		}
	};
}
