import { describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import axe from 'axe-core';
import ApplicationWizard from './ApplicationWizard.svelte';
import WizardRestoreHost from '$lib/testing/WizardRestoreHost.svelte';
import StudioLangHost from '$lib/testing/StudioLangHost.svelte';
import StudioLangHostPt from '$lib/testing/StudioLangHostPt.svelte';
import { formatAxeViolations, partitionAxeViolations } from '$lib/testing/axe';
import { emptyJobTarget } from '$lib/domain/application';
import { listTemplates } from '$lib/cv/templates';
import { listLetterTemplates } from '$lib/letter/templates';
import { studioCopy } from '$lib/ux/studio-copy';
import { M3_MOTION_DURATION_MS } from '$lib/ux/m3-motion';
import type { ComponentProps } from 'svelte';

type WizardProps = ComponentProps<typeof ApplicationWizard>;

function stubReducedMotion() {
	const original = window.matchMedia;
	window.matchMedia = ((query: string) => ({
		matches: String(query).includes('reduce'),
		media: query,
		onchange: null,
		addListener() {},
		removeListener() {},
		addEventListener() {},
		removeEventListener() {},
		dispatchEvent() {
			return false;
		}
	})) as typeof window.matchMedia;
	return () => {
		window.matchMedia = original;
	};
}

function baseProps(overrides: Partial<WizardProps> = {}): WizardProps {
	return {
		step: 'job',
		jobUrl: '',
		jobPaste: '',
		manualTitle: '',
		companyWebsite: '',
		companyNotes: '',
		job: null,
		facts: [],
		outputs: ['letter'],
		templates: listTemplates(),
		letterTemplates: listLetterTemplates(),
		templateId: 'harvard-college',
		letterTemplateId: 'harvard-mcs',
		lang: 'en',
		assist: false,
		canAssist: false,
		busy: false,
		stepSlow: false,
		error: null,
		warning: null,
		ingestJob: vi.fn(),
		researchCompany: vi.fn(),
		skipCompany: vi.fn(),
		create: vi.fn(),
		cancelStep: vi.fn(),
		leave: vi.fn(),
		toggleOutput: vi.fn(),
		selectTemplate: vi.fn(),
		selectLetterTemplate: vi.fn(),
		setLang: vi.fn(),
		...overrides
	};
}

async function mount(overrides: Partial<WizardProps> = {}, lang: 'en' | 'pt' = 'en') {
	return render(ApplicationWizard, baseProps(overrides), {
		wrapper: lang === 'pt' ? StudioLangHostPt : StudioLangHost
	});
}

async function expectAxeClean(container: HTMLElement, routeId: string) {
	const results = await axe.run(container);
	const { failing } = partitionAxeViolations(results.violations, [], { routeId });
	expect(formatAxeViolations(failing), formatAxeViolations(failing)).toBe('');
	expect(failing).toEqual([]);
}

describe('ApplicationWizard steps', () => {
	it('job step validates, focuses the first pending field, and stays bilingual', async () => {
		const ingestJob = vi.fn();
		const screen = await mount({ ingestJob });
		await expect.element(screen.getByRole('heading', { name: 'Target the job' })).toBeVisible();
		await expect.element(screen.getByRole('list', { name: 'Steps' })).toBeVisible();
		expect(screen.container.querySelector('[aria-current="step"]')?.textContent).toContain('Job');

		await userEvent.click(screen.getByRole('button', { name: 'Next' }));
		expect(ingestJob).not.toHaveBeenCalled();
		await expect.element(screen.getByText(studioCopy('en').wizard.jobNeedSource)).toBeVisible();
		expect(document.activeElement?.id).toBe('wizard-field-job-url');
		await expectAxeClean(screen.container, 'wizard-job');
		screen.unmount();

		const pt = await mount({ ingestJob }, 'pt');
		await userEvent.click(pt.getByRole('button', { name: 'Próximo' }));
		await expect.element(pt.getByText(studioCopy('pt').wizard.jobNeedSource)).toBeVisible();
	});

	it('job step calls ingest when a source is present', async () => {
		const ingestJob = vi.fn();
		const screen = await mount({
			ingestJob,
			jobUrl: 'https://example.com/jobs/platform'
		});
		await userEvent.click(screen.getByRole('button', { name: 'Next' }));
		expect(ingestJob).toHaveBeenCalledOnce();
	});

	it('does not move focus to the hidden step heading when a draft is restored', async () => {
		const restoreMotion = stubReducedMotion();
		try {
			const screen = await render(WizardRestoreHost);
			expect(document.activeElement?.id).not.toBe('wizard-step-heading');
			await userEvent.click(screen.getByRole('button', { name: 'Restore draft' }));
			expect(document.getElementById('wizard-step-heading')?.textContent).toBe('Company');
			expect(
				document.activeElement === document.body ||
					document.activeElement === document.documentElement ||
					document.activeElement == null
			).toBe(true);
			expect(document.activeElement?.id).not.toBe('wizard-step-heading');
		} finally {
			restoreMotion();
		}
	});

	it('does not steal focus from a field the user is already in', async () => {
		const screen = await mount({
			step: 'company',
			job: emptyJobTarget({
				companyName: 'Acme Cloud',
				jobTitle: 'Platform Engineer',
				rawText: 'Acme Cloud is hiring a Platform Engineer.'
			}),
			manualTitle: 'Platform Engineer'
		});
		await userEvent.click(screen.getByRole('button', { name: 'Back' }));
		const url = document.getElementById('wizard-field-job-url');
		expect(url).toBeInstanceOf(HTMLElement);
		url?.focus();
		expect(document.activeElement?.id).toBe('wizard-field-job-url');
		await new Promise((resolve) => setTimeout(resolve, M3_MOTION_DURATION_MS.medium2 + 80));
		expect(document.activeElement?.id).toBe('wizard-field-job-url');
	});

	it('moves focus under reduced motion without a shared-axis animation', async () => {
		const restoreMotion = stubReducedMotion();
		try {
			const screen = await mount({
				step: 'company',
				job: emptyJobTarget({
					companyName: 'Acme Cloud',
					jobTitle: 'Platform Engineer',
					rawText: 'Acme Cloud is hiring a Platform Engineer.'
				}),
				manualTitle: 'Platform Engineer'
			});
			expect(screen.container.querySelector('.wizard-pane')?.getAttribute('data-axis')).toBe(
				'none'
			);
			await userEvent.click(screen.getByRole('button', { name: 'Back' }));
			await expect.poll(() => document.activeElement?.id).toBe('wizard-step-heading');
			expect(document.activeElement?.textContent).toBe('Job');
			expect(screen.container.querySelector('.wizard-pane')?.getAttribute('data-axis')).toBe(
				'none'
			);
		} finally {
			restoreMotion();
		}
	});

	it('moves focus to the new step heading after a step change', async () => {
		const screen = await mount({
			step: 'company',
			job: emptyJobTarget({
				companyName: 'Acme Cloud',
				jobTitle: 'Platform Engineer',
				rawText: 'Acme Cloud is hiring a Platform Engineer.'
			}),
			manualTitle: 'Platform Engineer'
		});
		expect(document.getElementById('wizard-step-heading')?.textContent).toBe('Company');
		await userEvent.click(screen.getByRole('button', { name: 'Back' }));
		await expect.poll(() => document.activeElement?.id).toBe('wizard-step-heading');
		expect(document.activeElement?.textContent).toBe('Job');
		await expectAxeClean(screen.container, 'wizard-step-focus');
	});

	it('company step exposes clear Back, Skip, and Next', async () => {
		const researchCompany = vi.fn();
		const skipCompany = vi.fn();
		const screen = await mount({
			step: 'company',
			job: emptyJobTarget({
				companyName: 'Acme Cloud',
				jobTitle: 'Platform Engineer',
				rawText: 'Acme Cloud is hiring a Platform Engineer.'
			}),
			manualTitle: 'Platform Engineer',
			researchCompany,
			skipCompany
		});
		expect(screen.container.querySelector('[aria-current="step"]')?.textContent).toContain(
			'Company'
		);
		await expect.element(screen.getByRole('button', { name: 'Back' })).toBeVisible();
		await expect.element(screen.getByRole('button', { name: 'Skip research' })).toBeVisible();
		await userEvent.click(screen.getByRole('button', { name: 'Next' }));
		expect(researchCompany).toHaveBeenCalledOnce();
		await userEvent.click(screen.getByRole('button', { name: 'Skip research' }));
		expect(skipCompany).toHaveBeenCalledOnce();
		await expectAxeClean(screen.container, 'wizard-company');
	});

	it('outputs step creates the application and can go back', async () => {
		const create = vi.fn();
		const screen = await mount({
			step: 'outputs',
			job: emptyJobTarget({
				companyName: 'Acme Cloud',
				jobTitle: 'Platform Engineer',
				rawText: 'Acme Cloud is hiring a Platform Engineer.'
			}),
			create
		});
		expect(screen.container.querySelector('[aria-current="step"]')?.textContent).toContain(
			'Outputs'
		);
		expect(
			screen.getByRole('button', { name: 'Cover letter' }).element().getAttribute('aria-pressed')
		).toBe('true');
		expect(screen.getByRole('button', { name: 'CV' }).element().getAttribute('aria-pressed')).toBe(
			'false'
		);
		await expect.element(screen.getByRole('button', { name: 'Back' })).toBeVisible();
		await userEvent.click(screen.getByRole('button', { name: 'Create application' }));
		expect(create).toHaveBeenCalledOnce();
		await expectAxeClean(screen.container, 'wizard-outputs');
	});

	it('outputs step describes the empty-output error', async () => {
		const create = vi.fn();
		const screen = await mount({
			step: 'outputs',
			outputs: [],
			job: emptyJobTarget({
				companyName: 'Acme Cloud',
				jobTitle: 'Platform Engineer',
				rawText: 'Acme Cloud is hiring a Platform Engineer.'
			}),
			create
		});
		await userEvent.click(screen.getByRole('button', { name: 'Create application' }));
		expect(create).not.toHaveBeenCalled();
		const group = screen.container.querySelector('#wizard-field-outputs');
		expect(group?.getAttribute('aria-describedby')).toBe('wizard-field-outputs-error');
		await expect.element(screen.getByText(studioCopy('en').wizard.outputsNeedOne)).toBeVisible();
	});

	it('opens the M3 dialog instead of window.confirm when leaving with progress', async () => {
		const leave = vi.fn();
		const confirmSpy = vi.spyOn(window, 'confirm');
		const screen = await mount({
			jobUrl: 'https://example.com/jobs/platform',
			leave
		});
		await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
		expect(confirmSpy).not.toHaveBeenCalled();
		const dialog = page.getByRole('dialog', {
			name: studioCopy('en').wizard.unfinished
		});
		await expect.element(dialog).toBeVisible();
		await userEvent.click(page.getByRole('button', { name: 'Continue' }));
		expect(leave).toHaveBeenCalledOnce();
		confirmSpy.mockRestore();
	});

	it('dialog Cancel and Escape do not leave and restore focus', async () => {
		const leave = vi.fn();
		const screen = await mount({
			jobUrl: 'https://example.com/jobs/platform',
			leave
		});
		const cancel = screen.getByRole('button', { name: 'Cancel' });
		await userEvent.click(cancel);
		const dialog = page.getByRole('dialog', {
			name: studioCopy('en').wizard.unfinished
		});
		await expect.element(dialog).toBeVisible();

		await userEvent.click(page.getByRole('dialog').getByRole('button', { name: 'Cancel' }));
		await expect.poll(() => document.querySelector('[role="dialog"]')).toBeNull();
		expect(leave).not.toHaveBeenCalled();
		await expect.element(cancel).toHaveFocus();

		await userEvent.click(cancel);
		await expect
			.element(page.getByRole('dialog', { name: studioCopy('en').wizard.unfinished }))
			.toBeVisible();
		await userEvent.keyboard('{Escape}');
		await expect.poll(() => document.querySelector('[role="dialog"]')).toBeNull();
		expect(leave).not.toHaveBeenCalled();
		await expect.element(cancel).toHaveFocus();
	});
});
