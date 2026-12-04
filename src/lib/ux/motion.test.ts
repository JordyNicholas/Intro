import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	DEFAULT_EFFECTS_MS,
	FAST_EFFECTS_MS,
	REVEAL_FALLBACK_MAX_ARMS,
	REVEAL_FALLBACK_MS,
	dialogFade,
	isNearViewport,
	revealWhenVisible,
	shouldFadeRoute,
	standardDefaultEffects,
	standardFastEffects
} from './motion';

function stubWindow(
	extra: Record<string, unknown> = {}
): Record<string, Array<(...args: never[]) => void>> {
	const listeners: Record<string, Array<(...args: never[]) => void>> = {
		scroll: [],
		resize: []
	};
	vi.stubGlobal('window', {
		matchMedia: () => ({ matches: false }),
		innerWidth: 1280,
		innerHeight: 720,
		addEventListener: (type: string, cb: (...args: never[]) => void) => {
			listeners[type]?.push(cb);
		},
		removeEventListener: (type: string, cb: (...args: never[]) => void) => {
			listeners[type] = (listeners[type] ?? []).filter((fn) => fn !== cb);
		},
		requestAnimationFrame: (cb: FrameRequestCallback) => {
			cb(0);
			return 1;
		},
		cancelAnimationFrame: vi.fn(),
		...extra
	});
	return listeners;
}

const root = resolve(import.meta.dirname, '../../..');

function read(path: string): string {
	return readFileSync(resolve(root, path), 'utf8');
}

describe('route fade', () => {
	it('fades between studio screens and stays still on the first open', () => {
		expect(shouldFadeRoute(null, '/app')).toBe(false);
		expect(shouldFadeRoute('/', '/app')).toBe(false);
		expect(shouldFadeRoute('/', '/setup/ai')).toBe(false);
		expect(shouldFadeRoute('/app', '/app')).toBe(false);
		expect(shouldFadeRoute('/app', '/app/profile')).toBe(true);
		expect(shouldFadeRoute('/app', '/app/templates')).toBe(true);
		expect(shouldFadeRoute('/app/templates', '/app/applications/job-1')).toBe(true);
		expect(shouldFadeRoute('/app/applications/job-1', '/setup/ai')).toBe(true);
		expect(shouldFadeRoute('/setup/ai', '/')).toBe(false);
	});
});

describe('effects curves', () => {
	it('starts and ends on the unit interval without overshoot', () => {
		for (const ease of [standardFastEffects, standardDefaultEffects]) {
			expect(ease(0)).toBe(0);
			expect(ease(1)).toBe(1);
			for (let i = 0; i <= 20; i++) {
				const y = ease(i / 20);
				expect(y).toBeGreaterThanOrEqual(0);
				expect(y).toBeLessThanOrEqual(1);
			}
		}
	});
});

describe('section reveal', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
		vi.useRealTimers();
	});

	it('marks in immediately when reduced motion is on', () => {
		vi.stubGlobal('window', {
			matchMedia: (query: string) => ({ matches: query.includes('reduce') })
		});
		const node = { dataset: {} } as HTMLElement;
		const handle = revealWhenVisible(node);
		expect(node.dataset.reveal).toBe('in');
		handle.destroy();
	});

	it('waits off-screen then plays the short slide', () => {
		vi.stubGlobal('window', {
			matchMedia: () => ({ matches: false })
		});
		const observers: Array<{ cb: IntersectionObserverCallback; disconnect: () => void }> = [];
		vi.stubGlobal(
			'IntersectionObserver',
			class {
				disconnect = vi.fn();
				observe = vi.fn();
				constructor(cb: IntersectionObserverCallback) {
					observers.push({ cb, disconnect: this.disconnect });
				}
			}
		);
		const node = { dataset: {} } as HTMLElement;
		const handle = revealWhenVisible(node);
		expect(observers).toHaveLength(1);
		observers[0].cb(
			[{ isIntersecting: false } as IntersectionObserverEntry],
			{} as IntersectionObserver
		);
		expect(node.dataset.reveal).toBe('pending');
		observers[0].cb(
			[{ isIntersecting: true } as IntersectionObserverEntry],
			{} as IntersectionObserver
		);
		expect(node.dataset.reveal).toBe('in');
		expect(observers[0].disconnect).toHaveBeenCalled();
		handle.destroy();
	});

	it('reveals immediately when IntersectionObserver is missing', () => {
		vi.stubGlobal('window', {
			matchMedia: () => ({ matches: false })
		});
		vi.stubGlobal('IntersectionObserver', undefined);
		const node = { dataset: {} } as HTMLElement;
		const handle = revealWhenVisible(node);
		expect(node.dataset.reveal).toBe('in');
		handle.destroy();
	});

	it('reveals after the fallback if the observer never fires and the node is near the viewport', () => {
		vi.useFakeTimers();
		vi.stubGlobal('window', {
			matchMedia: () => ({ matches: false }),
			innerWidth: 1280,
			innerHeight: 720
		});
		const observers: Array<{ disconnect: () => void }> = [];
		vi.stubGlobal(
			'IntersectionObserver',
			class {
				disconnect = vi.fn();
				observe = vi.fn();
				constructor() {
					observers.push({ disconnect: this.disconnect });
				}
			}
		);
		const node = {
			dataset: {},
			getBoundingClientRect: () => ({ top: 80, left: 0, bottom: 200, right: 400 })
		} as HTMLElement;
		const handle = revealWhenVisible(node);
		expect(observers).toHaveLength(1);
		expect(node.dataset.reveal).toBeUndefined();
		vi.advanceTimersByTime(REVEAL_FALLBACK_MS - 1);
		expect(node.dataset.reveal).toBeUndefined();
		vi.advanceTimersByTime(1);
		expect(node.dataset.reveal).toBe('in');
		expect(observers[0].disconnect).toHaveBeenCalled();
		handle.destroy();
		vi.useRealTimers();
	});

	it('reveals when the section becomes near via the timer only, without a scroll', () => {
		vi.useFakeTimers();
		const listeners = stubWindow();
		vi.stubGlobal(
			'IntersectionObserver',
			class {
				disconnect = vi.fn();
				observe = vi.fn();
			}
		);
		let rect = { top: 4000, left: 0, bottom: 4200, right: 400 };
		const node = {
			dataset: {},
			getBoundingClientRect: () => rect
		} as HTMLElement;
		const handle = revealWhenVisible(node);
		expect(node.dataset.reveal).toBeUndefined();
		vi.advanceTimersByTime(REVEAL_FALLBACK_MS);
		expect(node.dataset.reveal).toBeUndefined();
		expect(listeners.scroll).toHaveLength(1);

		rect = { top: 80, left: 0, bottom: 280, right: 400 };
		vi.advanceTimersByTime(REVEAL_FALLBACK_MS);
		expect(node.dataset.reveal).toBe('in');
		expect(listeners.scroll).toEqual([]);
		handle.destroy();
		expect(vi.getTimerCount()).toBe(0);
		vi.useRealTimers();
	});

	it('does not stay pending once it gets near the viewport', () => {
		vi.useFakeTimers();
		const listeners = stubWindow();
		const observers: Array<{ cb: IntersectionObserverCallback; disconnect: () => void }> = [];
		vi.stubGlobal(
			'IntersectionObserver',
			class {
				disconnect = vi.fn();
				observe = vi.fn();
				constructor(cb: IntersectionObserverCallback) {
					observers.push({ cb, disconnect: this.disconnect });
				}
			}
		);
		let rect = { top: 4000, left: 0, bottom: 4200, right: 400 };
		const node = {
			dataset: {},
			getBoundingClientRect: () => rect
		} as HTMLElement;
		const handle = revealWhenVisible(node);
		observers[0].cb(
			[{ isIntersecting: false } as IntersectionObserverEntry],
			{} as IntersectionObserver
		);
		expect(node.dataset.reveal).toBe('pending');
		vi.advanceTimersByTime(REVEAL_FALLBACK_MS);
		expect(node.dataset.reveal).toBe('pending');
		expect(observers[0].disconnect).not.toHaveBeenCalled();

		rect = { top: 80, left: 0, bottom: 280, right: 400 };
		for (const fn of listeners.scroll) fn();
		expect(node.dataset.reveal).toBe('in');
		expect(observers[0].disconnect).toHaveBeenCalled();
		expect(listeners.scroll).toEqual([]);
		expect(listeners.resize).toEqual([]);
		handle.destroy();
		vi.useRealTimers();
	});

	it('clears fallback timers on destroy', () => {
		vi.useFakeTimers();
		stubWindow();
		vi.stubGlobal(
			'IntersectionObserver',
			class {
				disconnect = vi.fn();
				observe = vi.fn();
			}
		);
		const far = {
			dataset: {},
			getBoundingClientRect: () => ({ top: 4000, left: 0, bottom: 4200, right: 400 })
		} as HTMLElement;
		const pending = revealWhenVisible(far);
		expect(vi.getTimerCount()).toBeGreaterThan(0);
		pending.destroy();
		expect(vi.getTimerCount()).toBe(0);
		vi.useRealTimers();
	});

	it('stops re-arming the fallback after the first scroll and after a cap', () => {
		vi.useFakeTimers();
		const listeners = stubWindow();
		vi.stubGlobal(
			'IntersectionObserver',
			class {
				disconnect = vi.fn();
				observe = vi.fn();
			}
		);
		const far = {
			dataset: {},
			getBoundingClientRect: () => ({ top: 4000, left: 0, bottom: 4200, right: 400 })
		} as HTMLElement;
		const handle = revealWhenVisible(far);
		expect(vi.getTimerCount()).toBe(1);
		for (const fn of listeners.scroll) fn();
		expect(vi.getTimerCount()).toBe(0);
		expect(far.dataset.reveal).toBeUndefined();
		handle.destroy();

		const capped = {
			dataset: {},
			getBoundingClientRect: () => ({ top: 4000, left: 0, bottom: 4200, right: 400 })
		} as HTMLElement;
		revealWhenVisible(capped);
		vi.advanceTimersByTime(REVEAL_FALLBACK_MS * REVEAL_FALLBACK_MAX_ARMS);
		expect(capped.dataset.reveal).toBeUndefined();
		expect(vi.getTimerCount()).toBe(0);
		vi.useRealTimers();
	});

	it('removes viewport listeners on settle and destroy', () => {
		vi.useFakeTimers();
		const listeners = stubWindow();
		vi.stubGlobal(
			'IntersectionObserver',
			class {
				disconnect = vi.fn();
				observe = vi.fn();
			}
		);
		const far = {
			dataset: {},
			getBoundingClientRect: () => ({ top: 4000, left: 0, bottom: 4200, right: 400 })
		} as HTMLElement;
		const pending = revealWhenVisible(far);
		expect(listeners.scroll).toHaveLength(1);
		expect(listeners.resize).toHaveLength(1);
		pending.destroy();
		expect(listeners.scroll).toEqual([]);
		expect(listeners.resize).toEqual([]);
		expect(vi.getTimerCount()).toBe(0);

		const near = {
			dataset: {},
			getBoundingClientRect: () => ({ top: 80, left: 0, bottom: 200, right: 400 })
		} as HTMLElement;
		revealWhenVisible(near);
		expect(listeners.scroll).toHaveLength(1);
		vi.advanceTimersByTime(REVEAL_FALLBACK_MS);
		expect(near.dataset.reveal).toBe('in');
		expect(listeners.scroll).toEqual([]);
		expect(listeners.resize).toEqual([]);
		vi.useRealTimers();
	});
});

describe('isNearViewport', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it('treats a rect in or just outside the viewport as near', () => {
		vi.stubGlobal('window', { innerWidth: 1280, innerHeight: 720 });
		const node = {
			getBoundingClientRect: () => ({ top: 10, left: 10, bottom: 80, right: 80 })
		} as HTMLElement;
		expect(isNearViewport(node)).toBe(true);
	});

	it('rejects a rect far below the viewport', () => {
		vi.stubGlobal('window', { innerWidth: 1280, innerHeight: 720 });
		const node = {
			getBoundingClientRect: () => ({ top: 4000, left: 0, bottom: 4100, right: 100 })
		} as HTMLElement;
		expect(isNearViewport(node)).toBe(false);
	});
});

describe('dialog fade', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it('uses 200ms unless reduced motion is set', () => {
		expect(dialogFade().duration).toBe(DEFAULT_EFFECTS_MS);
		expect(FAST_EFFECTS_MS).toBe(150);

		vi.stubGlobal('window', {
			matchMedia: (query: string) => ({ matches: query.includes('reduce') })
		});
		expect(dialogFade().duration).toBe(0);
	});
});

describe('motion on the screens', () => {
	const css = read('src/app.css');
	const landing = read('src/routes/+page.svelte');
	const layout = read('src/routes/+layout.svelte');
	const working = [
		'src/routes/app/+page.svelte',
		'src/routes/app/profile/+page.svelte',
		'src/routes/app/templates/+page.svelte',
		'src/routes/app/applications/[id]/+page.svelte',
		'src/routes/setup/ai/+page.svelte'
	];

	it('keeps reduced motion in force and limits travel to the short reveal', () => {
		expect(css).toContain('animation-duration: 0.01ms !important;');
		expect(css).toContain('transition-duration: 0.01ms !important;');
		expect(css).toContain('scroll-behavior: smooth;');
		expect(css).toContain('scroll-behavior: auto;');
		expect(css).not.toContain('mark-draw');
		expect(css).not.toContain('motion-rise');
		expect(css).not.toContain('1.06');
		expect(css).not.toContain('translateY(1px)');
		expect(css).toContain('@keyframes motion-reveal');
		expect(css).toContain('transform: translateY(0.75rem);');
		expect(css).toContain('cubic-bezier(0.2, 0, 0, 1)');
		expect(css).toContain('var(--md-sys-motion-easing-standard)');
		expect(css).toContain('var(--md-sys-motion-duration-short3)');
		expect(css).toContain('var(--md-sys-motion-duration-short4)');
		expect(css).not.toContain('cubic-bezier(0.34, 0.8, 0.34, 1)');
		expect(css).not.toContain('cubic-bezier(0.31, 0.94, 0.34, 1)');
		expect(css).toContain('transition-duration: 0s;');
		expect(css).toContain("html[data-nav-dir='forward']::view-transition-new(root)");
		expect(css).toContain(".wizard-pane[data-axis='forward']");
		expect(css).toContain("main[tabindex='-1']:focus");
	});

	it('fades the landing hero and reveals #how when motion is allowed', () => {
		expect(landing).toContain('class="motion-fade ');
		expect(landing).not.toContain('motion-rise');
		expect(landing).not.toContain('motion-mark');
		const how = landing.slice(landing.indexOf('id="how"'));
		expect(how).toContain('motion-reveal');
		expect(how).toContain('use:revealWhenVisible');
		expect(how).not.toContain('motion-fade');
		expect(how).not.toContain('animation-delay');
		expect(read('src/lib/components/brand/BrandMark.svelte')).not.toContain('motion-mark');
		expect(layout).toContain('onNavigate((navigation) => applyNavTransition(navigation))');
		expect(layout).not.toContain('class:route-fade');
		expect(css).not.toContain('.route-fade');
		expect(layout).toContain('<BrandLockup size="sm" />');
	});

	it('does not rise on working screens', () => {
		for (const path of working) {
			const page = read(path);
			expect(page).not.toContain('motion-rise');
			expect(page).not.toContain('motion-mark');
			expect(page).not.toContain('motion-fade');
		}
	});

	it('fades a pane swap only below the expanded breakpoint', () => {
		const desk = read('src/routes/app/applications/[id]/+page.svelte');
		expect(desk).toContain('class:desk-panes--swap={paneSwap}');
		expect(desk).toContain('paneSwap = true');
		expect(desk).toContain('paneSwap = false');
		const narrow = css.slice(css.indexOf('@media (max-width: 839px)'));
		expect(narrow).toContain(".desk-panes--swap[data-pane='draft'] .desk-panes__primary");
		expect(narrow).toContain('fade-in var(--md-sys-motion-duration-short4)');
		expect(css.slice(0, css.indexOf('@media (max-width: 839px)'))).not.toContain(
			'desk-panes--swap'
		);
	});

	it('pulses placeholders on the short lists and fades the indicator', () => {
		expect(read('src/routes/app/+page.svelte')).toContain('list-skeleton');
		expect(read('src/routes/app/+page.svelte')).toContain('duration: 160');
		expect(read('src/routes/app/templates/+page.svelte')).toContain('list-skeleton');
		expect(read('src/routes/app/templates/+page.svelte')).toContain('content-fade');
		expect(read('src/routes/app/profile/+page.svelte')).not.toContain('skeleton');
		expect(read('src/routes/app/applications/[id]/+page.svelte')).not.toContain('skeleton');
		expect(read('src/lib/components/BusyBar.svelte')).toContain('motion-indicator');
		expect(css).toContain('animation: skeleton-pulse');
		expect(css).toContain('animation: none !important;');
	});

	it('fades the sample dialog and leaves the paper preview still', () => {
		const dialog = read('src/lib/components/cv/SampleCvDialog.svelte');
		expect(dialog).toContain('transition:fade={dialogFade()}');
		expect(dialog).toContain('paper-sheet');
		expect(dialog).not.toContain('scale');
		const preview = read('src/lib/components/cv/TemplatePreview.svelte');
		expect(preview).not.toContain('transition:');
		expect(preview).not.toContain('animation');
		expect(read('src/lib/components/LetterEditor.svelte')).not.toContain('paper-sheet');
	});
});
