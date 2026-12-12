import { prefersReducedMotion, shouldFadeRoute } from './motion';
import { stepIndex, type WizardStepId } from './wizard-validate';

export type AxisDirection = 'forward' | 'back' | 'none';

const STUDIO_NAV_ORDER = ['/app', '/app/profile', '/app/templates'] as const;

type ViewTransition = {
	finished: Promise<void>;
};

type ViewTransitionDocument = Document & {
	startViewTransition: (cb: () => void | Promise<void>) => ViewTransition;
};

export type NavLike = {
	from?: { url: { pathname: string } } | null;
	to?: { url: { pathname: string } } | null;
	complete: Promise<unknown>;
};

function navIndex(path: string): number {
	if (path === '/app' || path.startsWith('/app/applications')) return 0;
	const exact = (STUDIO_NAV_ORDER as readonly string[]).indexOf(path);
	if (exact >= 0) return exact;
	if (path.startsWith('/setup')) return STUDIO_NAV_ORDER.length;
	return -1;
}

/** Shared-axis X: next/deeper is forward (slides left); back/shallower slides right. */
export function navDirection(from: string | null, to: string): AxisDirection {
	if (!from || !shouldFadeRoute(from, to)) return 'none';
	if (to.startsWith(`${from}/`)) return 'forward';
	if (from.startsWith(`${to}/`)) return 'back';
	const a = navIndex(from);
	const b = navIndex(to);
	if (a >= 0 && b >= 0 && a !== b) return b > a ? 'forward' : 'back';
	return 'forward';
}

export function wizardAxisDirection(from: WizardStepId, to: WizardStepId): AxisDirection {
	const delta = stepIndex(to) - stepIndex(from);
	if (delta > 0) return 'forward';
	if (delta < 0) return 'back';
	return 'none';
}

function isLinuxDesktopWebView(doc: Document): boolean {
	const view = doc.defaultView;
	return Boolean(
		view &&
		/^Linux/i.test(view.navigator.platform) &&
		('__TAURI_INTERNALS__' in view || '__TAURI__' in view)
	);
}

export function canStartViewTransition(doc: Document = document): boolean {
	if (prefersReducedMotion() || isLinuxDesktopWebView(doc)) return false;
	return typeof (doc as ViewTransitionDocument).startViewTransition === 'function';
}

let navDirGeneration = 0;
let activeWorkspaceTransition: Promise<void> | undefined;

export function workspaceTransitionSettled(): Promise<void> {
	return activeWorkspaceTransition ?? Promise.resolve();
}

/** SvelteKit `onNavigate` helper. Resolves inside `startViewTransition` so the DOM swap is captured. */
export function applyNavTransition(
	navigation: NavLike,
	doc: Document = document,
	onLinuxEnter?: (direction: Exclude<AxisDirection, 'none'>) => void
): void | Promise<void> {
	if (!navigation.to) return;
	const from = navigation.from?.url.pathname ?? null;
	const to = navigation.to.url.pathname;
	const dir = navDirection(from, to);
	if (dir === 'none' || prefersReducedMotion()) return;

	// WebKitGTK can crash while taking route snapshots with software rendering
	// (WebKit bug 324730). Keep directional motion without capturing the old page.
	if (isLinuxDesktopWebView(doc)) {
		if (onLinuxEnter) {
			const token = ++navDirGeneration;
			void navigation.complete.then(
				() => {
					if (token === navDirGeneration && !prefersReducedMotion()) onLinuxEnter(dir);
				},
				() => {}
			);
		}
		return;
	}
	if (!canStartViewTransition(doc)) return;

	const vtDoc = doc as ViewTransitionDocument;
	const token = ++navDirGeneration;
	vtDoc.documentElement.dataset.navDir = dir;
	const studioPath = /^\/(app|setup)(?:\/|$)/;
	const isWorkspace = Boolean(from && studioPath.test(from) && studioPath.test(to));
	if (isWorkspace) vtDoc.documentElement.dataset.navSurface = 'workspace';
	else delete vtDoc.documentElement.dataset.navSurface;
	return new Promise((resolve) => {
		const done = () => {
			if (token !== navDirGeneration) return;
			delete vtDoc.documentElement.dataset.navDir;
			delete vtDoc.documentElement.dataset.navSurface;
			activeWorkspaceTransition = undefined;
		};
		try {
			const transition = vtDoc.startViewTransition(async () => {
				resolve();
				await navigation.complete;
			});
			if (isWorkspace) {
				activeWorkspaceTransition = transition.finished.catch(() => {});
			}
			void transition.finished.then(done, done);
		} catch {
			done();
			resolve();
		}
	});
}
