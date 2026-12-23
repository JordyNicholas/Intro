import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { goto } from '$app/navigation';
import NewApplicationPageHost from '$lib/testing/NewApplicationPageHost.svelte';
import { stubReducedMotion } from '$lib/testing/reduced-motion';
import { STORAGE_KEY as CONNECTION_STORAGE_KEY } from '$lib/domain/ai-connection';
import { emptyJobTarget } from '$lib/domain/application';
import { johnDoeSampleProfile } from '$lib/cv/sample-profile';
import { profileStorageKey } from '$lib/profile/slots';
import {
	saveWizardDraft,
	WIZARD_DRAFT_STORAGE_KEY,
	WIZARD_DRAFT_VERSION
} from '$lib/job/wizard-draft';

vi.mock('$app/navigation', () => ({
	goto: vi.fn()
}));

function seedStudio() {
	localStorage.setItem(
		CONNECTION_STORAGE_KEY,
		JSON.stringify({ kind: 'manual', provider: 'manual', status: 'manual' })
	);
	localStorage.setItem(profileStorageKey('en'), JSON.stringify(johnDoeSampleProfile()));
}

const job = emptyJobTarget({
	companyName: 'Acme Cloud',
	jobTitle: 'Platform Engineer',
	rawText: 'Acme Cloud is hiring a Platform Engineer.'
});

beforeEach(() => {
	sessionStorage.removeItem(WIZARD_DRAFT_STORAGE_KEY);
});

afterEach(() => {
	sessionStorage.removeItem(WIZARD_DRAFT_STORAGE_KEY);
	localStorage.clear();
});

describe('new application page restore', () => {
	it('opens a fresh job intake with a saved profile and no AI connection', async () => {
		vi.mocked(goto).mockClear();
		localStorage.setItem(profileStorageKey('en'), JSON.stringify(johnDoeSampleProfile()));
		await render(NewApplicationPageHost);
		await expect
			.poll(() => document.getElementById('wizard-step-heading')?.textContent)
			.toBe('Job');
		expect(goto).not.toHaveBeenCalled();
		expect(localStorage.getItem(CONNECTION_STORAGE_KEY)).toBeNull();
	});

	it('does not steal focus to the step heading when a saved draft is restored', async () => {
		seedStudio();
		saveWizardDraft({
			step: 'details',
			jobUrl: 'https://example.com/jobs/platform',
			jobPaste: '',
			jobTitle: 'Platform Engineer',
			companyWebsite: '',
			companyNotes: '',
			job,
			facts: [],
			outputs: ['letter'],
			fit: false,
			draftVersion: WIZARD_DRAFT_VERSION,
			templateId: 'harvard-college',
			letterTemplateId: 'harvard-mcs',
			lang: 'en'
		});
		const restoreMotion = stubReducedMotion();
		try {
			await render(NewApplicationPageHost);
			await expect
				.poll(() => document.getElementById('wizard-step-heading')?.textContent)
				.toBe('Details');
			expect(document.activeElement).toBe(document.body);
			expect(document.activeElement?.id).not.toBe('wizard-step-heading');
		} finally {
			restoreMotion();
		}
	});

	it('opens a legacy draft as unchosen', async () => {
		seedStudio();
		sessionStorage.setItem(
			WIZARD_DRAFT_STORAGE_KEY,
			JSON.stringify({
				step: 'company',
				jobUrl: 'https://example.com/jobs/platform',
				jobPaste: '',
				jobTitle: 'Platform Engineer',
				companyWebsite: '',
				companyNotes: '',
				job,
				facts: [],
				outputs: ['letter'],
				templateId: 'harvard-college',
				letterTemplateId: 'harvard-mcs',
				lang: 'en',
				updatedAt: '2026-01-01T00:00:00.000Z'
			})
		);
		const restoreMotion = stubReducedMotion();
		try {
			await render(NewApplicationPageHost);
			await expect
				.poll(() => document.getElementById('wizard-step-heading')?.textContent)
				.toBe('Outputs');
			expect(
				(document.getElementById('wizard-output-letter') as HTMLInputElement | null)?.checked
			).toBe(false);
			expect(
				(document.getElementById('wizard-output-cv') as HTMLInputElement | null)?.checked
			).toBe(false);
			expect(
				(document.getElementById('wizard-output-fit') as HTMLInputElement | null)?.checked
			).toBe(false);
			expect(document.querySelector('[data-stepper-caption]')?.textContent).toBe('Step 2');
		} finally {
			restoreMotion();
		}
	});

	it('restores the source notice independently of AI assistance', async () => {
		seedStudio();
		saveWizardDraft({
			draftVersion: WIZARD_DRAFT_VERSION,
			step: 'outputs',
			jobUrl: 'https://example.com/jobs/platform',
			jobPaste: job.rawText,
			job,
			jobImport: { source: 'paste_fallback', assistance: 'llm', fetchFailure: 'fetch_failed' },
			companyWebsite: '',
			companyNotes: '',
			facts: [],
			outputs: ['cv'],
			fit: false
		});
		const screen = await render(NewApplicationPageHost);
		const status = screen.getByText('The URL could not be read. Using the pasted job description.');
		await expect.element(status).toBeVisible();
		await expect
			.element(screen.getByText('AI assisted with extracting the job details.'))
			.toBeVisible();
	});

	it('restores a v2 draft with fit checked', async () => {
		seedStudio();
		saveWizardDraft({
			step: 'outputs',
			jobUrl: 'https://example.com/jobs/platform',
			jobPaste: '',
			jobTitle: 'Platform Engineer',
			companyWebsite: '',
			companyNotes: '',
			job,
			facts: [],
			outputs: [],
			fit: true,
			draftVersion: WIZARD_DRAFT_VERSION,
			templateId: 'harvard-college',
			letterTemplateId: 'harvard-mcs',
			lang: 'en'
		});
		const restoreMotion = stubReducedMotion();
		try {
			await render(NewApplicationPageHost);
			await expect
				.poll(() => document.getElementById('wizard-step-heading')?.textContent)
				.toBe('Outputs');
			const fit = document.getElementById('wizard-output-fit') as HTMLInputElement | null;
			expect(fit?.checked).toBe(true);
			expect(fit?.disabled).toBe(false);
			expect(document.querySelector('[data-stepper-caption]')?.textContent).toBe('Step 2 of 2');
			expect(document.body.textContent).not.toContain('Coming soon');
		} finally {
			restoreMotion();
		}
	});
});
