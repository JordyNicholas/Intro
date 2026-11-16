import { M3_MOTION_DURATION_MS, M3_MOTION_EASING } from './m3-motion';

/** Standard scheme, effects tokens. Opacity only — these curves do not overshoot. */

export const FAST_EFFECTS_MS = M3_MOTION_DURATION_MS.short3;
export const DEFAULT_EFFECTS_MS = M3_MOTION_DURATION_MS.short4;

const standardEasing = cubicBezier(...M3_MOTION_EASING.standard);
const fastEffects = standardEasing;
const defaultEffects = standardEasing;

export function standardFastEffects(t: number): number {
	return fastEffects(clampUnit(t));
}

export function standardDefaultEffects(t: number): number {
	return defaultEffects(clampUnit(t));
}

export function prefersReducedMotion(): boolean {
	if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
	return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Sample dialog. 200ms in and out. Duration 0 when reduced motion is on. */
export function dialogFade(): { duration: number; easing: (t: number) => number } {
	return {
		duration: prefersReducedMotion() ? 0 : DEFAULT_EFFECTS_MS,
		easing: standardDefaultEffects
	};
}

/** If IntersectionObserver never fires, still reveal so the section is not stuck at opacity 0. */
export const REVEAL_FALLBACK_MS = 800;
export const REVEAL_FALLBACK_MAX_ARMS = 8;
export const REVEAL_VIEWPORT_MARGIN_PX = 64;

/** True when `node` intersects the viewport plus a small margin. */
export function isNearViewport(node: HTMLElement, marginPx = REVEAL_VIEWPORT_MARGIN_PX): boolean {
	if (typeof node.getBoundingClientRect !== 'function') return true;
	let rect: DOMRect;
	try {
		rect = node.getBoundingClientRect();
	} catch {
		return true;
	}
	const vw = typeof window === 'undefined' ? 0 : (window.innerWidth ?? 0);
	const vh = typeof window === 'undefined' ? 0 : (window.innerHeight ?? 0);
	return (
		rect.bottom >= -marginPx &&
		rect.right >= -marginPx &&
		rect.top <= vh + marginPx &&
		rect.left <= vw + marginPx
	);
}

/** Reveal a landing section when it enters the viewport. No-op under reduced motion. */
export function revealWhenVisible(node: HTMLElement): { destroy(): void } {
	if (prefersReducedMotion() || typeof IntersectionObserver !== 'function') {
		node.dataset.reveal = 'in';
		return { destroy() {} };
	}

	let first = true;
	let settled = false;
	let sawScroll = false;
	let fallbackArms = 0;
	let fallback: ReturnType<typeof setTimeout> | undefined;
	let frame = 0;
	const io = new IntersectionObserver(
		(entries) => {
			const visible = entries.some((entry) => entry.isIntersecting);
			if (visible) {
				node.dataset.reveal = first ? 'ready' : 'in';
				settle();
			} else {
				node.dataset.reveal = 'pending';
			}
			first = false;
		},
		{
			threshold: 0,
			rootMargin: `${REVEAL_VIEWPORT_MARGIN_PX}px 0px ${REVEAL_VIEWPORT_MARGIN_PX}px 0px`
		}
	);

	function tryFallbackReveal() {
		if (settled) return;
		if (isNearViewport(node)) {
			node.dataset.reveal = 'in';
			settle();
			return;
		}
		if (sawScroll || fallbackArms >= REVEAL_FALLBACK_MAX_ARMS) {
			clearTimeout(fallback);
			fallback = undefined;
			return;
		}
		armFallback();
	}

	function armFallback() {
		clearTimeout(fallback);
		fallbackArms += 1;
		fallback = setTimeout(tryFallbackReveal, REVEAL_FALLBACK_MS);
	}

	function scheduleViewportCheck() {
		if (settled || frame) return;
		frame = scheduleFrame(() => {
			frame = 0;
			tryFallbackReveal();
		});
	}

	function onScroll() {
		sawScroll = true;
		scheduleViewportCheck();
	}

	function onResize() {
		scheduleViewportCheck();
	}

	function settle() {
		if (settled) return;
		settled = true;
		io.disconnect();
		clearTimeout(fallback);
		fallback = undefined;
		if (frame) {
			cancelFrame(frame);
			frame = 0;
		}
		if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
			window.removeEventListener('scroll', onScroll);
			window.removeEventListener('resize', onResize);
		}
	}

	if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
		window.addEventListener('scroll', onScroll, { passive: true });
		window.addEventListener('resize', onResize, { passive: true });
	}

	armFallback();
	io.observe(node);
	return {
		destroy() {
			settle();
		}
	};
}

/** Fade the studio main region only when moving between studio screens. */
export function shouldFadeRoute(previous: string | null, next: string): boolean {
	if (previous === null || previous === next) return false;
	return isStudioPath(previous) && isStudioPath(next);
}

function isStudioPath(path: string): boolean {
	return path.startsWith('/app') || path.startsWith('/setup');
}

function scheduleFrame(cb: (time: number) => void): number {
	if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
		return window.requestAnimationFrame(cb);
	}
	if (typeof requestAnimationFrame === 'function') {
		return requestAnimationFrame(cb);
	}
	return setTimeout(() => cb(0), 0) as unknown as number;
}

function cancelFrame(id: number) {
	if (typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
		window.cancelAnimationFrame(id);
		return;
	}
	if (typeof cancelAnimationFrame === 'function') {
		cancelAnimationFrame(id);
		return;
	}
	clearTimeout(id);
}

function clampUnit(t: number): number {
	if (t <= 0) return 0;
	if (t >= 1) return 1;
	return t;
}

/** Solve y for x on a cubic bezier. Control points stay inside the unit square for effects. */
function cubicBezier(x1: number, y1: number, x2: number, y2: number): (x: number) => number {
	const cx = 3 * x1;
	const bx = 3 * (x2 - x1) - cx;
	const ax = 1 - cx - bx;
	const cy = 3 * y1;
	const by = 3 * (y2 - y1) - cy;
	const ay = 1 - cy - by;

	const sampleX = (t: number) => ((ax * t + bx) * t + cx) * t;
	const sampleY = (t: number) => ((ay * t + by) * t + cy) * t;
	const sampleDX = (t: number) => (3 * ax * t + 2 * bx) * t + cx;

	return (x: number) => {
		if (x <= 0) return 0;
		if (x >= 1) return 1;
		let t = x;
		for (let i = 0; i < 8; i++) {
			const dx = sampleX(t) - x;
			const slope = sampleDX(t);
			if (Math.abs(dx) < 1e-6) break;
			if (Math.abs(slope) < 1e-6) break;
			t -= dx / slope;
		}
		return sampleY(t);
	};
}
