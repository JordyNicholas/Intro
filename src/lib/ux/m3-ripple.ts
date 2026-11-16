import { prefersReducedMotion } from './motion';

const HOST =
	'.m3-state-layer, .btn-primary, .btn-outline, .btn-secondary, .chip-btn, .chip-btn-active, .file-btn, .theme-toggle, .studio-nav__link, .list-row, .notice__dismiss';

function isDisabled(host: HTMLElement): boolean {
	if (host.hasAttribute('disabled') || host.getAttribute('aria-disabled') === 'true') return true;
	if (host instanceof HTMLButtonElement && host.disabled) return true;
	return Boolean(host.closest('[disabled], [aria-disabled="true"]'));
}

/** Pointer-origin ripple on press. No-op under reduced motion or on disabled hosts. */
export function enableM3Ripples(root: ParentNode = document): () => void {
	function onPointerDown(event: Event) {
		if (!(event instanceof PointerEvent) || event.button !== 0) return;
		if (prefersReducedMotion()) return;
		const host = (event.target as Element | null)?.closest?.(HOST);
		if (!(host instanceof HTMLElement)) return;
		if (isDisabled(host)) return;
		const rect = host.getBoundingClientRect();
		const span = document.createElement('span');
		span.className = 'm3-ripple';
		span.style.left = `${event.clientX - rect.left}px`;
		span.style.top = `${event.clientY - rect.top}px`;
		host.append(span);
		span.addEventListener('animationend', () => span.remove(), { once: true });
	}

	root.addEventListener('pointerdown', onPointerDown);
	return () => root.removeEventListener('pointerdown', onPointerDown);
}
