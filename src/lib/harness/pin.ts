import type { HarnessComponentId, HarnessState } from './matrix';

export const HARNESS_PIN_HOVER = 'harness-pin-hover';
export const HARNESS_PIN_FOCUS = 'harness-pin-focus';
export const HARNESS_PIN_CONTAINED = 'harness-pin-contained';

const HOVER_SELECTORS: Partial<Record<HarnessComponentId, string>> = {
	'theme-toggle': '.theme-toggle',
	'studio-lang-toggle': '.studio-lang button',
	'studio-nav': '.studio-nav__link',
	'template-preview': '.template-preview--interactive',
	'btn-primary': '.btn-primary',
	'btn-secondary': '.btn-secondary',
	'btn-outline': '.btn-outline',
	'chip-btn': '.chip-btn, .chip-btn-active'
};

const FOCUS_SELECTORS: Partial<Record<HarnessComponentId, string>> = {
	'theme-toggle': '.theme-toggle',
	'studio-lang-toggle': '.studio-lang button',
	'studio-nav': '.studio-nav__link',
	'btn-primary': '.btn-primary',
	'btn-secondary': '.btn-secondary',
	'btn-outline': '.btn-outline',
	'chip-btn': '.chip-btn, .chip-btn-active',
	'field-input': '.field-input'
};

const CONTAINED_SELECTORS: Partial<Record<HarnessComponentId, string>> = {
	'sample-cv-dialog': '.sample-cv-dialog, .sample-cv-dialog__backdrop',
	'notice-region': '.notice-region'
};

export type HarnessPinSpec = {
	component: HarnessComponentId;
	state: HarnessState;
};

function pinsFor(spec: HarnessPinSpec): { className: string; selector: string }[] {
	const pins: { className: string; selector: string }[] = [];
	if (spec.state === 'hover' && HOVER_SELECTORS[spec.component]) {
		pins.push({ className: HARNESS_PIN_HOVER, selector: HOVER_SELECTORS[spec.component]! });
	}
	if (spec.state === 'focus' && FOCUS_SELECTORS[spec.component]) {
		pins.push({ className: HARNESS_PIN_FOCUS, selector: FOCUS_SELECTORS[spec.component]! });
	}
	if (CONTAINED_SELECTORS[spec.component]) {
		pins.push({
			className: HARNESS_PIN_CONTAINED,
			selector: CONTAINED_SELECTORS[spec.component]!
		});
	}
	return pins;
}

function applyPin(node: HTMLElement, className: string, selector: string): HTMLElement[] {
	const targets = [...node.querySelectorAll<HTMLElement>(selector)];
	for (const el of targets) el.classList.add(className);
	return targets;
}

/** Svelte action: stamp pin classes onto product nodes (no descendant CSS). */
export function pinSpecimen(node: HTMLElement, spec: HarnessPinSpec) {
	let pinned: { className: string; nodes: HTMLElement[] }[] = [];

	const restamp = (next: HarnessPinSpec) => {
		for (const row of pinned) {
			for (const el of row.nodes) el.classList.remove(row.className);
		}
		pinned = pinsFor(next).map((pin) => ({
			className: pin.className,
			nodes: applyPin(node, pin.className, pin.selector)
		}));
	};

	restamp(spec);
	const mo = new MutationObserver(() => restamp(spec));
	mo.observe(node, { childList: true, subtree: true });

	return {
		update(next: HarnessPinSpec) {
			spec = next;
			restamp(next);
		},
		destroy() {
			mo.disconnect();
			for (const row of pinned) {
				for (const el of row.nodes) el.classList.remove(row.className);
			}
		}
	};
}
