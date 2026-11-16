import { describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import axe from 'axe-core';
import ApplicationWizard from './ApplicationWizard.svelte';
import WizardRestoreHost from '$lib/testing/WizardRestoreHost.svelte';
import WizardToggleHost from '$lib/testing/WizardToggleHost.svelte';
import WizardFitCreateHost from '$lib/testing/WizardFitCreateHost.svelte';
import StudioLangHost from '$lib/testing/StudioLangHost.svelte';
import StudioLangHostPt from '$lib/testing/StudioLangHostPt.svelte';
import { formatAxeViolations, partitionAxeViolations } from '$lib/testing/axe';
import { stubReducedMotion } from '$lib/testing/reduced-motion';
import { emptyJobTarget } from '$lib/domain/application';
import { emptyProfile } from '$lib/domain/profile';
import { listTemplates } from '$lib/cv/templates';
import { listLetterTemplates } from '$lib/letter/templates';
import { studioCopy } from '$lib/ux/studio-copy';
import { M3_MOTION_DURATION_MS } from '$lib/ux/m3-motion';
import type { ComponentProps } from 'svelte';

type WizardProps = ComponentProps<typeof ApplicationWizard>;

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
		outputs: [],
		fit: false,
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
		create: vi.fn(),
		cancelStep: vi.fn(),
		leave: vi.fn(),
		toggleOutput: vi.fn(),
		toggleFit: vi.fn(),
		selectTemplate: vi.fn(),
		selectLetterTemplate: vi.fn(),
		setLang: vi.fn(),
		profile: emptyProfile({
			id: 'profile-acme',
			skills: ['TypeScript'],
			experience: [
				{
					id: 'exp-1',
					company: 'Acme Cloud',
					title: 'Platform Engineer',
					bullets: ['Shipped billing APIs.']
				}
			]
		}),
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

const filledJob = {
	job: emptyJobTarget({
		companyName: 'Acme Cloud',
		jobTitle: 'Platform Engineer',
		rawText: 'Acme Cloud is hiring a Platform Engineer.'
	}),
	jobUrl: 'https://example.com/jobs/platform',
	manualTitle: 'Platform Engineer'
};

describe('ApplicationWizard steps', () => {
	it('job step validates, focuses the first pending field, and stays bilingual', async () => {
		const ingestJob = vi.fn();
		const screen = await mount({ ingestJob });
		await expect.element(screen.getByRole('heading', { name: 'Target the job' })).toBeVisible();
		await expect.element(screen.getByRole('list', { name: 'Steps' })).toBeVisible();
		expect(screen.container.querySelector('[aria-current="step"]')?.textContent).toContain('Job');
		expect(screen.container.querySelector('[data-stepper-caption]')?.textContent).toBe('Step 1');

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
			expect(document.getElementById('wizard-step-heading')?.textContent).toBe('Details');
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

	it('does not announce in the aria-live region when a draft is restored', async () => {
		const restoreMotion = stubReducedMotion();
		try {
			const screen = await render(WizardRestoreHost);
			expect(screen.container.querySelector('[data-stepper-live]')?.textContent).toBe('');
			await userEvent.click(screen.getByRole('button', { name: 'Restore draft' }));
			expect(document.getElementById('wizard-step-heading')?.textContent).toBe('Details');
			await new Promise((resolve) => setTimeout(resolve, M3_MOTION_DURATION_MS.medium2 + 80));
			expect(screen.container.querySelector('[data-stepper-live]')?.textContent).toBe('');
		} finally {
			restoreMotion();
		}
	});

	it('does not steal focus from a field the user is already in', async () => {
		const screen = await mount({
			step: 'outputs',
			...filledJob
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
				step: 'outputs',
				...filledJob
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
			step: 'outputs',
			...filledJob
		});
		expect(document.getElementById('wizard-step-heading')?.textContent).toBe('Outputs');
		await userEvent.click(screen.getByRole('button', { name: 'Back' }));
		await expect.poll(() => document.activeElement?.id).toBe('wizard-step-heading');
		expect(document.activeElement?.textContent).toBe('Job');
		await expectAxeClean(screen.container, 'wizard-step-focus');
	});

	it('renders the stepper for none, map only, letter, and cv+letter', async () => {
		const none = await mount({ step: 'outputs', ...filledJob });
		expect(none.container.querySelector('[data-stepper-caption]')?.textContent).toBe('Step 2');
		expect(none.container.querySelectorAll('.m3-stepper__item')).toHaveLength(2);
		expect(none.container.querySelector('[data-stepper-pending]')?.textContent).toBe(
			studioCopy('en').wizard.stepsPending
		);
		expect(none.container.querySelector('[aria-current="step"]')?.textContent).toContain('Outputs');
		await expectAxeClean(none.container, 'wizard-stepper-none');
		none.unmount();

		const map = await mount({ step: 'outputs', fit: true, ...filledJob });
		expect(map.container.querySelector('[data-stepper-caption]')?.textContent).toBe('Step 2');
		expect(map.container.querySelectorAll('.m3-stepper__item')).toHaveLength(2);
		expect(map.container.querySelector('[data-stepper-pending]')?.textContent).toBe(
			studioCopy('en').wizard.stepsPending
		);
		map.unmount();

		const letter = await mount({
			step: 'outputs',
			outputs: ['letter'],
			...filledJob
		});
		expect(letter.container.querySelector('[data-stepper-caption]')?.textContent).toBe(
			'Step 2 of 3'
		);
		expect(letter.container.querySelectorAll('.m3-stepper__item')).toHaveLength(3);
		expect(letter.container.querySelector('[data-stepper-pending]')).toBeNull();
		letter.unmount();

		const both = await mount({
			step: 'details',
			outputs: ['cv', 'letter'],
			...filledJob
		});
		expect(both.container.querySelector('[data-stepper-caption]')?.textContent).toBe('Step 3 of 3');
		expect(both.container.querySelectorAll('.m3-stepper__item')).toHaveLength(3);
		expect(both.container.querySelector('[aria-current="step"]')?.textContent).toContain('Details');
	});

	it('keeps Continue aria-disabled until an output is chosen, then alerts and focuses the group', async () => {
		const create = vi.fn();
		const screen = await mount({
			step: 'outputs',
			outputs: [],
			create,
			...filledJob
		});
		const continueBtn = screen
			.getByRole('button', { name: 'Continue' })
			.element() as HTMLButtonElement;
		expect(continueBtn.getAttribute('aria-disabled')).toBe('true');
		expect(continueBtn.disabled).toBe(false);
		continueBtn.click();
		expect(create).not.toHaveBeenCalled();
		await expect.element(screen.getByText(studioCopy('en').wizard.outputsNeedOne)).toBeVisible();
		expect(
			screen.container.querySelector('#wizard-field-outputs')?.getAttribute('aria-describedby')
		).toBe('wizard-field-outputs-error');
		expect(
			screen.container.querySelector('#wizard-field-outputs-error')?.getAttribute('role')
		).toBe('alert');
		await expect.poll(() => document.activeElement?.id).toBe('wizard-field-outputs');
		await expectAxeClean(screen.container, 'wizard-outputs-empty');
	});

	it('does not create when only the fit map is selected', async () => {
		const create = vi.fn();
		const screen = await mount({
			step: 'outputs',
			outputs: [],
			fit: true,
			create,
			...filledJob
		});
		const continueBtn = screen
			.getByRole('button', { name: 'Continue' })
			.element() as HTMLButtonElement;
		expect(continueBtn.getAttribute('aria-disabled')).toBe('true');
		continueBtn.click();
		expect(create).not.toHaveBeenCalled();
		await expect.element(screen.getByText(studioCopy('en').wizard.outputsNeedOne)).toBeVisible();
	});

	it('does not block fit-only Continue when the fit card is enabled', async () => {
		const create = vi.fn();
		const screen = await mount({
			step: 'outputs',
			outputs: [],
			fit: true,
			fitEnabled: true,
			create,
			...filledJob
		});
		const continueBtn = screen.getByRole('button', { name: 'Continue' });
		expect(continueBtn.element().getAttribute('aria-disabled')).toBeNull();
		const fit = screen.getByRole('checkbox', { name: 'Fit map' }).element() as HTMLInputElement;
		expect(fit.disabled).toBe(false);
		expect(fit.checked).toBe(true);
		await userEvent.click(continueBtn);
		expect(create).toHaveBeenCalledOnce();
		expect(screen.container.textContent).not.toContain(studioCopy('en').wizard.outputsNeedOne);
		await expectAxeClean(screen.container, 'wizard-fit-only-enabled');
	});

	it('keeps the Fit map card disabled and announced as coming soon', async () => {
		const toggleFit = vi.fn();
		const screen = await mount({
			step: 'outputs',
			fit: true,
			toggleFit,
			...filledJob
		});
		const copy = studioCopy('en').wizard;
		const fit = screen.getByRole('checkbox', { name: 'Fit map' }).element() as HTMLInputElement;
		expect(fit.disabled).toBe(true);
		expect(fit.checked).toBe(false);
		expect(fit.getAttribute('aria-labelledby')).toBe(
			'wizard-output-fit-title wizard-output-fit-soon'
		);
		expect(fit.getAttribute('aria-describedby')).toBe('wizard-output-fit-lead');
		const card = fit.closest('.m3-choice-card');
		expect(card?.getAttribute('data-disabled')).toBe('true');
		expect(screen.container.querySelector('#wizard-output-fit-soon')?.textContent).toBe(
			copy.comingSoon
		);
		await expect.element(screen.getByText(copy.fitMapLead)).toBeVisible();
		expect(toggleFit).not.toHaveBeenCalled();
		await expectAxeClean(screen.container, 'wizard-fit-coming-soon');
	});

	it('outputs checkboxes are keyboard operable and describe the combination', async () => {
		const toggleOutput = vi.fn();
		const toggleFit = vi.fn();
		const screen = await mount({
			step: 'outputs',
			toggleOutput,
			toggleFit,
			...filledJob
		});
		await expect.element(screen.getByRole('checkbox', { name: 'Cover letter' })).toBeVisible();
		await expect.element(screen.getByRole('checkbox', { name: 'CV' })).toBeVisible();
		await expect.element(screen.getByRole('checkbox', { name: 'Fit map' })).toBeVisible();
		expect(screen.container.querySelector('[data-output-combo]')?.textContent).toBe(
			studioCopy('en').wizard.comboNone
		);
		screen.getByRole('checkbox', { name: 'Cover letter' }).element().focus();
		await userEvent.keyboard(' ');
		expect(toggleOutput).toHaveBeenCalledWith('letter');
		await expectAxeClean(screen.container, 'wizard-outputs');
	});

	it('letter requires a job title and cv alone does not', async () => {
		const create = vi.fn();
		const letter = await mount({
			step: 'details',
			outputs: ['letter'],
			manualTitle: '',
			create,
			job: emptyJobTarget({
				companyName: 'Acme Cloud',
				rawText: 'Acme Cloud is hiring a Platform Engineer.'
			}),
			jobUrl: 'https://example.com/jobs/platform'
		});
		await expect.element(letter.getByText(studioCopy('en').wizard.gateJobTitle)).toBeVisible();
		await userEvent.click(letter.getByRole('button', { name: 'Create application' }));
		expect(create).not.toHaveBeenCalled();
		await expect.poll(() => document.activeElement?.id).toBe('wizard-field-job-title');
		letter.unmount();

		const cv = await mount({
			...filledJob,
			step: 'details',
			outputs: ['cv'],
			manualTitle: '',
			create
		});
		expect(cv.container.textContent).not.toContain(studioCopy('en').wizard.gateJobTitle);
		await userEvent.click(cv.getByRole('button', { name: 'Create application' }));
		expect(create).toHaveBeenCalledOnce();
	});

	it('does not show the job-title error on Outputs or Job after Back', async () => {
		const create = vi.fn();
		const titleError = studioCopy('en').wizard.gateJobTitle;
		const screen = await mount({
			step: 'details',
			outputs: ['letter'],
			manualTitle: '',
			create,
			job: emptyJobTarget({
				companyName: 'Acme Cloud',
				rawText: 'Acme Cloud is hiring a Platform Engineer.'
			}),
			jobUrl: 'https://example.com/jobs/platform'
		});
		await expect.element(screen.getByText(titleError)).toBeVisible();
		await userEvent.click(screen.getByRole('button', { name: 'Create application' }));
		expect(create).not.toHaveBeenCalled();
		await userEvent.click(screen.getByRole('button', { name: 'Back' }));
		await expect
			.poll(() => document.getElementById('wizard-step-heading')?.textContent)
			.toBe('Outputs');
		expect(screen.container.textContent).not.toContain(titleError);
		expect(screen.container.querySelector('#wizard-field-outputs-error')).toBeNull();
		await expectAxeClean(screen.container, 'wizard-title-error-outputs');
		await userEvent.click(screen.getByRole('button', { name: 'Back' }));
		await expect
			.poll(() => document.getElementById('wizard-step-heading')?.textContent)
			.toBe('Job');
		expect(screen.container.textContent).not.toContain(titleError);
		expect(
			screen.container.querySelector('#wizard-field-job-url')?.getAttribute('aria-invalid')
		).not.toBe('true');
		await expectAxeClean(screen.container, 'wizard-title-error-job');
	});

	it('blocks Continue and Create on blocking gates and focuses fieldRef', async () => {
		const create = vi.fn();
		const empty = emptyProfile({ id: 'profile-empty' });
		const outputs = await mount({
			step: 'outputs',
			outputs: ['letter'],
			create,
			profile: empty,
			...filledJob
		});
		const continueBtn = outputs.getByRole('button', { name: 'Continue' });
		await userEvent.click(continueBtn);
		expect(create).not.toHaveBeenCalled();
		expect(document.getElementById('wizard-step-heading')?.textContent).toBe('Outputs');
		await expect.element(outputs.getByText(studioCopy('en').wizard.gateProfile)).toBeVisible();
		const profileLink = outputs.getByRole('link', {
			name: studioCopy('en').wizard.goToProfile
		});
		await expect.element(profileLink).toBeVisible();
		await expect.poll(() => document.activeElement?.id).toBe('wizard-gate-profile');
		await expectAxeClean(outputs.container, 'wizard-profile-empty-outputs');
		outputs.unmount();

		const details = await mount({
			step: 'details',
			outputs: ['letter'],
			create,
			profile: empty,
			...filledJob
		});
		await userEvent.click(details.getByRole('button', { name: 'Create application' }));
		expect(create).not.toHaveBeenCalled();
		await expect.element(details.getByText(studioCopy('en').wizard.gateProfile)).toBeVisible();
		expect(
			details.container.querySelector('[data-gate="profile_empty"]')?.getAttribute('role')
		).toBe('alert');
		await expect.poll(() => document.activeElement?.id).toBe('wizard-gate-profile');
		await expectAxeClean(details.container, 'wizard-profile-empty-details');
	});

	it('restored fit plus cv/letter is 3 steps and Create uses only the documents', async () => {
		const screen = await render(WizardFitCreateHost);
		expect(screen.container.querySelector('[data-stepper-caption]')?.textContent).toBe(
			'Step 3 of 3'
		);
		expect(screen.container.querySelectorAll('.m3-stepper__item')).toHaveLength(3);
		expect(screen.container.querySelector('[data-stepper-pending]')).toBeNull();
		await userEvent.click(screen.getByRole('button', { name: 'Back' }));
		const fit = screen.getByRole('checkbox', { name: 'Fit map' }).element() as HTMLInputElement;
		expect(fit.disabled).toBe(true);
		expect(fit.checked).toBe(false);
		await expectAxeClean(screen.container, 'wizard-fit-restore-create');
		await userEvent.click(screen.getByRole('button', { name: 'Continue' }));
		await userEvent.click(screen.getByRole('button', { name: 'Create application' }));
		expect(screen.container.querySelector('[data-created]')?.getAttribute('data-created')).toBe(
			JSON.stringify({ outputs: ['cv', 'letter'], fit: true })
		);
	});

	it('does not announce a stepper total after restore or while the total is unknown', async () => {
		const screen = await render(WizardToggleHost);
		await userEvent.click(screen.getByRole('button', { name: 'Back' }));
		await userEvent.click(screen.getByRole('checkbox', { name: 'Cover letter' }));
		await new Promise((resolve) => setTimeout(resolve, M3_MOTION_DURATION_MS.medium2 + 80));
		expect(screen.container.querySelector('[data-stepper-live]')?.textContent).toBe('');
		await userEvent.click(screen.getByRole('checkbox', { name: 'Cover letter' }));
		await new Promise((resolve) => setTimeout(resolve, M3_MOTION_DURATION_MS.medium2 + 80));
		expect(screen.container.querySelector('[data-stepper-live]')?.textContent).toBe(
			studioCopy('en').wizard.stepsChanged(3)
		);
	});

	it('re-announces the same stepper total after 3 → nothing → 3', async () => {
		const now3 = studioCopy('en').wizard.stepsChanged(3);
		const screen = await render(WizardToggleHost);
		const live = () => screen.container.querySelector('[data-stepper-live]')?.textContent ?? '';
		await userEvent.click(screen.getByRole('button', { name: 'Back' }));
		await userEvent.click(screen.getByRole('checkbox', { name: 'Cover letter' }));
		await new Promise((resolve) => setTimeout(resolve, M3_MOTION_DURATION_MS.medium2 + 80));
		expect(live()).toBe('');
		await userEvent.click(screen.getByRole('checkbox', { name: 'Cover letter' }));
		await new Promise((resolve) => setTimeout(resolve, M3_MOTION_DURATION_MS.medium2 + 80));
		expect(live()).toBe(now3);
		await userEvent.click(screen.getByRole('checkbox', { name: 'Cover letter' }));
		await new Promise((resolve) => setTimeout(resolve, M3_MOTION_DURATION_MS.medium2 + 80));
		expect(live()).toBe(now3);
		const node = screen.container.querySelector('[data-stepper-live]');
		expect(node).toBeInstanceOf(HTMLElement);
		const texts: string[] = [];
		const observer = new MutationObserver(() => {
			texts.push(node?.textContent ?? '');
		});
		observer.observe(node as Node, { childList: true, characterData: true, subtree: true });
		await userEvent.click(screen.getByRole('checkbox', { name: 'Cover letter' }));
		await new Promise((resolve) => setTimeout(resolve, M3_MOTION_DURATION_MS.medium2 + 80));
		observer.disconnect();
		expect(texts).toContain('');
		expect(texts.at(-1)).toBe(now3);
		expect(live()).toBe(now3);
	});

	it('unchecking an output keeps its data for a later recheck', async () => {
		const screen = await render(WizardToggleHost);
		await expect.element(screen.getByRole('option', { name: 'Harvard MCS' })).toBeVisible();
		await userEvent.click(screen.getByRole('button', { name: 'Back' }));
		await userEvent.click(screen.getByRole('checkbox', { name: 'Cover letter' }));
		expect(screen.getByRole('checkbox', { name: 'Cover letter' }).element()).toHaveProperty(
			'checked',
			false
		);
		await userEvent.click(screen.getByRole('checkbox', { name: 'Cover letter' }));
		await userEvent.click(screen.getByRole('button', { name: 'Continue' }));
		await expect.element(screen.getByRole('option', { name: 'Harvard MCS' })).toBeVisible();
		expect(
			(screen.container.querySelector('#wizard-field-company-notes') as HTMLTextAreaElement | null)
				?.value
		).toBe('Knew the team from a meetup.');
	});

	it('details step exposes language, templates, and optional company research', async () => {
		const researchCompany = vi.fn();
		const screen = await mount({
			step: 'details',
			outputs: ['letter'],
			researchCompany,
			...filledJob
		});
		expect(screen.container.querySelector('[aria-current="step"]')?.textContent).toContain(
			'Details'
		);
		await expect.element(screen.getByRole('button', { name: 'Back' })).toBeVisible();
		await expect.element(screen.getByRole('button', { name: 'Gather facts' })).toBeVisible();
		await userEvent.click(screen.getByRole('button', { name: 'Gather facts' }));
		expect(researchCompany).toHaveBeenCalledOnce();
		await expectAxeClean(screen.container, 'wizard-details-company');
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
