import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	applyNavTransition,
	canStartViewTransition,
	navDirection,
	wizardAxisDirection
} from './view-transition';

describe('navDirection', () => {
	it('uses shared-axis X: deeper/next is forward, shallower/back is back', () => {
		expect(navDirection(null, '/app')).toBe('none');
		expect(navDirection('/', '/app')).toBe('none');
		expect(navDirection('/app', '/app')).toBe('none');
		expect(navDirection('/app', '/app/profile')).toBe('forward');
		expect(navDirection('/app/profile', '/app')).toBe('back');
		expect(navDirection('/app/profile', '/app/templates')).toBe('forward');
		expect(navDirection('/app/templates', '/app/profile')).toBe('back');
		expect(navDirection('/app', '/app/applications/job-1')).toBe('forward');
		expect(navDirection('/app/applications/job-1', '/app')).toBe('back');
		expect(navDirection('/app', '/setup/ai')).toBe('forward');
		expect(navDirection('/setup/ai', '/app')).toBe('back');
	});
});

describe('wizardAxisDirection', () => {
	it('slides next left (forward) and back right', () => {
		expect(wizardAxisDirection('job', 'outputs')).toBe('forward');
		expect(wizardAxisDirection('outputs', 'details')).toBe('forward');
		expect(wizardAxisDirection('details', 'outputs')).toBe('back');
		expect(wizardAxisDirection('outputs', 'job')).toBe('back');
		expect(wizardAxisDirection('job', 'job')).toBe('none');
	});
});

describe('view transition fallbacks', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it('skips the API under reduced motion', () => {
		vi.stubGlobal('window', {
			matchMedia: (query: string) => ({ matches: query.includes('reduce') })
		});
		const doc = {
			startViewTransition: vi.fn(),
			documentElement: { dataset: {} as Record<string, string> }
		} as unknown as Document;
		expect(canStartViewTransition(doc)).toBe(false);
		expect(
			applyNavTransition(
				{
					from: { url: { pathname: '/app' } },
					to: { url: { pathname: '/app/profile' } },
					complete: Promise.resolve()
				},
				doc
			)
		).toBeUndefined();
		expect(
			(doc as Document & { startViewTransition: ReturnType<typeof vi.fn> }).startViewTransition
		).not.toHaveBeenCalled();
	});

	it('skips animation when startViewTransition is missing', () => {
		vi.stubGlobal('window', {
			matchMedia: () => ({ matches: false })
		});
		const doc = {
			documentElement: { dataset: {} as Record<string, string> }
		} as unknown as Document;
		expect(canStartViewTransition(doc)).toBe(false);
		expect(
			applyNavTransition(
				{
					from: { url: { pathname: '/app' } },
					to: { url: { pathname: '/app/profile' } },
					complete: Promise.resolve()
				},
				doc
			)
		).toBeUndefined();
	});

	it('uses lightweight directional entry instead of snapshots in the Linux Tauri WebView', async () => {
		vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });
		const startViewTransition = vi.fn();
		const enter = vi.fn();
		let finish!: () => void;
		const complete = new Promise<void>((resolve) => {
			finish = resolve;
		});
		const doc = {
			defaultView: { navigator: { platform: 'Linux x86_64' }, __TAURI_INTERNALS__: {} },
			startViewTransition
		} as unknown as Document;
		expect(canStartViewTransition(doc)).toBe(false);
		expect(
			applyNavTransition(
				{
					from: { url: { pathname: '/setup/ai' } },
					to: { url: { pathname: '/app' } },
					complete
				},
				doc,
				enter
			)
		).toBeUndefined();
		expect(enter).not.toHaveBeenCalled();
		finish();
		await complete;
		expect(enter).toHaveBeenCalledOnce();
		expect(enter).toHaveBeenCalledWith('back');
		expect(startViewTransition).not.toHaveBeenCalled();
	});

	it('preserves snapshots in a Linux browser and on other Tauri platforms', () => {
		vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });
		for (const defaultView of [
			{ navigator: { platform: 'Linux x86_64' } },
			{ navigator: { platform: 'Win32' }, __TAURI_INTERNALS__: {} },
			{ navigator: { platform: 'MacIntel' }, __TAURI_INTERNALS__: {} }
		]) {
			expect(
				canStartViewTransition({ defaultView, startViewTransition: vi.fn() } as unknown as Document)
			).toBe(true);
		}
	});

	it('runs startViewTransition and sets the nav direction', async () => {
		vi.stubGlobal('window', {
			matchMedia: () => ({ matches: false })
		});
		const startViewTransition = vi.fn((cb: () => void | Promise<void>) => {
			expect(dataset.navDir).toBe('forward');
			expect(dataset.navSurface).toBe('workspace');
			void cb();
			return { finished: Promise.resolve() };
		});
		const dataset: Record<string, string> = {};
		const doc = {
			startViewTransition,
			documentElement: { dataset }
		} as unknown as Document;
		const result = applyNavTransition(
			{
				from: { url: { pathname: '/app' } },
				to: { url: { pathname: '/app/profile' } },
				complete: Promise.resolve()
			},
			doc
		);
		expect(result).toBeInstanceOf(Promise);
		await result;
		expect(startViewTransition).toHaveBeenCalledOnce();
		await Promise.resolve();
		expect(dataset.navDir).toBeUndefined();
		expect(dataset.navSurface).toBeUndefined();
	});

	it('does not let the first navigation clear the second data-nav-dir', async () => {
		vi.stubGlobal('window', {
			matchMedia: () => ({ matches: false })
		});
		let resolveFirst!: () => void;
		let resolveSecond!: () => void;
		const firstFinished = new Promise<void>((resolve) => {
			resolveFirst = resolve;
		});
		const secondFinished = new Promise<void>((resolve) => {
			resolveSecond = resolve;
		});
		let calls = 0;
		const startViewTransition = vi.fn((cb: () => void | Promise<void>) => {
			void cb();
			calls += 1;
			return { finished: calls === 1 ? firstFinished : secondFinished };
		});
		const dataset: Record<string, string> = {};
		const doc = {
			startViewTransition,
			documentElement: { dataset }
		} as unknown as Document;

		void applyNavTransition(
			{
				from: { url: { pathname: '/app' } },
				to: { url: { pathname: '/app/profile' } },
				complete: Promise.resolve()
			},
			doc
		);
		expect(dataset.navDir).toBe('forward');
		void applyNavTransition(
			{
				from: { url: { pathname: '/app/profile' } },
				to: { url: { pathname: '/app' } },
				complete: Promise.resolve()
			},
			doc
		);
		expect(dataset.navDir).toBe('back');

		resolveFirst();
		await firstFinished;
		expect(dataset.navDir).toBe('back');

		resolveSecond();
		await secondFinished;
		expect(dataset.navDir).toBeUndefined();
	});
});
