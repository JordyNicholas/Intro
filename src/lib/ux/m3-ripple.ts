import { M3_MOTION_DURATION_MS } from './m3-motion';
import { prefersReducedMotion } from './motion';

const HOST =
	'.m3-state-layer, .btn-primary, .btn-outline, .btn-secondary, .chip-btn, .chip-btn-active, .file-btn, .theme-toggle, .studio-nav__link, .list-row, .notice__dismiss';

/** Longer than the ripple animation (`medium2`) so a missed `animationend` still cleans up. */
export const RIPPLE_SAFETY_MS = M3_MOTION_DURATION_MS.long4;

function isDisabled(host: HTMLElement): boolean {
	if (host.hasAttribute('disabled') || host.getAttribute('aria-disabled') === 'true') return true;
	if (host instanceof HTMLButtonElement && host.disabled) return true;
	return Boolean(host.closest('[disabled], [aria-disabled="true"]'));
}

function spawnRipple(host: HTMLElement, clientX: number, clientY: number) {
	const rect = host.getBoundingClientRect();
	const span = document.createElement('span');
	span.className = 'm3-ripple';
	span.style.left = `${clientX - rect.left}px`;
	span.style.top = `${clientY - rect.top}px`;
	host.append(span);

	let safety = 0;
	const cleanup = () => {
		if (safety) {
			clearTimeout(safety);
			safety = 0;
		}
		span.removeEventListener('animationend', cleanup);
		span.remove();
	};
	span.addEventListener('animationend', cleanup, { once: true });
	safety = window.setTimeout(cleanup, RIPPLE_SAFETY_MS);
}

/** Pointer-origin ripple on press. No-op under reduced motion or on disabled hosts. */
export function enableM3Ripples(root: ParentNode = document): () => void {
	function onPointerDown(event: Event) {
		if (!(event instanceof PointerEvent) || event.button !== 0) return;
		if (prefersReducedMotion()) return;
		const host = (event.target as Element | null)?.closest?.(HOST);
		if (!(host instanceof HTMLElement)) return;
		if (isDisabled(host)) return;
		spawnRipple(host, event.clientX, event.clientY);
	}

	root.addEventListener('pointerdown', onPointerDown);
	return () => root.removeEventListener('pointerdown', onPointerDown);
}
