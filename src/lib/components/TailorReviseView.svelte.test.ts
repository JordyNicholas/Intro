import { describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import axe from 'axe-core';
import TailorReviseView from './TailorReviseView.svelte';
import { formatAxeViolations, partitionAxeViolations } from '$lib/testing/axe';
import { AXE_TAILOR_NARROW_VIEWPORT } from '$lib/testing/axe-routes';
import { GENERATION_FIXTURES } from '$lib/ui/generation-view.fixtures';
import { TAILOR_REVISE_FIXTURES } from '$lib/ui/tailor-revise-view.fixtures';
import { tailorReviseCopy, type TailorReviseLang } from '$lib/ui/tailor-revise-view';
import { studioCopy } from '$lib/ux/studio-copy';
import type { GenerationViewModel } from '$lib/ui/generation-view';
import type { CvTemplate } from '$lib/domain/template';
import type { LetterTemplate } from '$lib/domain/letter-template';

type MountOpts = {
	lang?: TailorReviseLang;
	cvHtml?: string | null;
	letterHtml?: string | null;
	cvView?: GenerationViewModel | null;
	letterView?: GenerationViewModel | null;
	busyCv?: boolean;
	error?: string | null;
	errorScope?: 'cv' | 'letter' | null;
	templates?: CvTemplate[];
	letterTemplates?: LetterTemplate[];
	onGenerateCv?: () => void;
	onGenerateLetter?: () => void;
	onCancelCv?: () => void;
	onSelectTemplate?: (id: string) => void;
};

async function mount(opts: MountOpts = {}) {
	return render(TailorReviseView, {
		lang: opts.lang ?? 'en',
		documentLang: opts.lang ?? 'en',
		showCv: true,
		showLetter: true,
		dualOutputs: true,
		reviewDone: true,
		cvHtml: opts.cvHtml ?? null,
		letterHtml: opts.letterHtml ?? null,
		cvView: opts.cvView ?? null,
		letterView: opts.letterView ?? null,
		busyCv: opts.busyCv ?? false,
		busyLetter: false,
		error: opts.error ?? null,
		errorScope: opts.errorScope ?? null,
		templates: opts.templates ?? TAILOR_REVISE_FIXTURES.cvTemplates,
		letterTemplates: opts.letterTemplates ?? TAILOR_REVISE_FIXTURES.letterTemplates,
		selectedTemplateId:
			(opts.templates ?? TAILOR_REVISE_FIXTURES.cvTemplates)[0]?.id ?? 'harvard-college',
		selectedLetterTemplateId:
			(opts.letterTemplates ?? TAILOR_REVISE_FIXTURES.letterTemplates)[0]?.id ?? 'harvard-college',
		onSelectTemplate: opts.onSelectTemplate ?? (() => undefined),
		onSelectLetterTemplate: () => undefined,
		onGenerateCv: opts.onGenerateCv ?? (() => undefined),
		onGenerateLetter: opts.onGenerateLetter ?? (() => undefined),
		onCancelCv: opts.onCancelCv ?? (() => undefined),
		onCancelLetter: () => undefined
	});
}

async function expectAxeClean(container: HTMLElement, routeId: string) {
	const results = await axe.run(container);
	const { failing } = partitionAxeViolations(results.violations, [], { routeId });
	expect(formatAxeViolations(failing), formatAxeViolations(failing)).toBe('');
	expect(failing).toEqual([]);
}

describe('TailorReviseView', () => {
	it('shows the bilingual usage guide and generate actions', async () => {
		const en = tailorReviseCopy('en');
		const screen = await mount();
		await expect.element(screen.getByRole('heading', { name: en.buildDrafts })).toBeVisible();
		await expect.element(screen.getByText(en.guideTitle)).toBeVisible();
		await expect.element(screen.getByText(en.guideGenerate)).toBeVisible();
		await expect.element(screen.getByText(en.guideCancel)).toBeVisible();
		await expect.element(screen.getByRole('button', { name: en.generateCv })).toBeVisible();
		await expect.element(screen.getByRole('button', { name: en.generateLetter })).toBeVisible();
		screen.unmount();

		const pt = tailorReviseCopy('pt');
		const pickers = studioCopy('pt').pickers;
		const ptScreen = await mount({ lang: 'pt' });
		await expect.element(ptScreen.getByText(pt.guideRewrite)).toBeVisible();
		await expect.element(ptScreen.getByRole('button', { name: pt.generateCv })).toBeVisible();
		await expect.element(ptScreen.getByText(pickers.cvTemplate)).toBeVisible();
		await expect.element(ptScreen.getByText(pickers.letterModel)).toBeVisible();
		await expect
			.element(ptScreen.getByRole('listbox', { name: pickers.cvTemplates }))
			.toBeVisible();
		await expect
			.element(ptScreen.getByRole('listbox', { name: pickers.letterModels }))
			.toBeVisible();
	});

	it('generates immediately when there is no draft', async () => {
		const onGenerateCv = vi.fn();
		const screen = await mount({ onGenerateCv });
		await userEvent.click(screen.getByRole('button', { name: tailorReviseCopy('en').generateCv }));
		expect(onGenerateCv).toHaveBeenCalledOnce();
		expect(document.querySelector('[role="dialog"]')).toBeNull();
	});

	it('asks in a Dialog before regenerating a draft', async () => {
		const onGenerateCv = vi.fn();
		const en = tailorReviseCopy('en');
		const screen = await mount({ cvHtml: '<p>Jane Doe</p>', onGenerateCv });
		await userEvent.click(screen.getByRole('button', { name: en.regenerateCv }));
		const dialog = page.getByRole('dialog', { name: en.replaceTitleCv });
		await expect.element(dialog).toBeVisible();
		await expect.element(page.getByText(en.replaceCv)).toBeVisible();

		await userEvent.click(page.getByRole('button', { name: en.cancel }));
		await expect.poll(() => document.querySelector('[role="dialog"]')).toBeNull();
		expect(onGenerateCv).not.toHaveBeenCalled();

		await userEvent.click(screen.getByRole('button', { name: en.regenerateCv }));
		await userEvent.click(page.getByRole('button', { name: en.replaceDraft, exact: true }));
		await expect.poll(() => document.querySelector('[role="dialog"]')).toBeNull();
		expect(onGenerateCv).toHaveBeenCalledOnce();
	});

	it('asks in a Dialog before changing the model of an existing draft', async () => {
		const onSelectTemplate = vi.fn();
		const en = tailorReviseCopy('en');
		const next = TAILOR_REVISE_FIXTURES.cvTemplates[1]!;
		const screen = await mount({
			cvHtml: '<p>Jane Doe</p>',
			onSelectTemplate
		});
		await userEvent.click(
			screen
				.getByRole('listbox', { name: studioCopy('en').pickers.cvTemplates })
				.getByRole('option', { name: next.name })
		);
		await expect.element(page.getByRole('dialog', { name: en.changeTitleCv })).toBeVisible();
		await userEvent.click(page.getByRole('button', { name: en.replaceDraft, exact: true }));
		expect(onSelectTemplate).toHaveBeenCalledWith(next.id);
	});

	it('shows generate, cancel, and error states through GenerationView', async () => {
		const onCancelCv = vi.fn();
		const en = tailorReviseCopy('en');
		const screen = await mount({
			templates: [],
			letterTemplates: [],
			busyCv: true,
			cvView: GENERATION_FIXTURES.running,
			error: 'Could not generate the CV.',
			errorScope: 'cv',
			onCancelCv
		});
		expect(screen.container.querySelector('[data-stage-state="running"]')).not.toBeNull();
		expect(screen.container.querySelector('#action-error-cv')).toBeNull();
		expect(screen.container.querySelectorAll('button').length).toBeGreaterThan(0);
		expect(
			[...screen.container.querySelectorAll('button')].filter((el) => el.textContent === en.cancel)
		).toHaveLength(1);
		const cancel = screen.getByRole('button', { name: en.cancel });
		await cancel.click();
		expect(onCancelCv).toHaveBeenCalledOnce();
		screen.unmount();

		const failed = await mount({
			templates: [],
			letterTemplates: [],
			cvView: GENERATION_FIXTURES.rateLimited,
			error: 'Could not generate the CV.',
			errorScope: 'cv'
		});
		expect(failed.container.querySelector('[data-generation="status"]')).not.toBeNull();
		expect(failed.container.querySelector('#action-error-cv')).toBeNull();
		failed.unmount();

		const cancelled = await mount({
			templates: [],
			letterTemplates: [],
			cvView: GENERATION_FIXTURES.aborted
		});
		expect(cancelled.container.querySelector('[data-stage-state="cancelled"]')).not.toBeNull();
		cancelled.unmount();

		const preflight = await mount({
			templates: [],
			letterTemplates: [],
			error: 'Import a profile before generating.',
			errorScope: 'cv'
		});
		await expect.element(preflight.getByText('Import a profile before generating.')).toBeVisible();
		expect(preflight.container.querySelector('#action-error-cv')).not.toBeNull();
		expect(preflight.container.querySelector('[data-generation="status"]')).toBeNull();
	});

	it('stays axe-clean at 414px across generate, error, and cancelled', async () => {
		await page.viewport(AXE_TAILOR_NARROW_VIEWPORT.width, AXE_TAILOR_NARROW_VIEWPORT.height);
		const running = await mount({
			templates: [],
			letterTemplates: [],
			cvView: GENERATION_FIXTURES.running,
			busyCv: true
		});
		await expect
			.element(running.getByRole('heading', { name: tailorReviseCopy('en').buildDrafts }))
			.toBeVisible();
		await expectAxeClean(running.container, 'TailorReviseView-414-running');
		running.unmount();

		const cancelled = await mount({
			templates: [],
			letterTemplates: [],
			cvView: GENERATION_FIXTURES.aborted
		});
		await expectAxeClean(cancelled.container, 'TailorReviseView-414-cancelled');
		cancelled.unmount();

		const pt = await mount({ lang: 'pt', templates: [], letterTemplates: [] });
		await expectAxeClean(pt.container, 'TailorReviseView-414-pt');
		await page.viewport(1280, 800);
	});
});
