import { prefersReducedMotion, standardFastEffects } from './motion';

export const WORKSPACE_MOTION_MS = 160;

export function enterWorkspaceSurface(node: HTMLElement, direction = 1): Animation | undefined {
	if (prefersReducedMotion() || typeof node.animate !== 'function') return;
	return node.animate(
		[
			{ opacity: 0.76, transform: `translateX(${direction * 8}px)` },
			{ opacity: 1, transform: 'none' }
		],
		{ duration: WORKSPACE_MOTION_MS, easing: 'cubic-bezier(.2,.65,.3,1)' }
	);
}

/** Svelte's reversible transition keeps the panel stable during rapid close/reopen. */
export function workspaceInspectorTransition(_node: HTMLElement) {
	return {
		duration: prefersReducedMotion() ? 0 : WORKSPACE_MOTION_MS,
		easing: standardFastEffects,
		css: (progress: number) => `opacity:${progress};transform:translateX(${(1 - progress) * 8}px)`
	};
}
