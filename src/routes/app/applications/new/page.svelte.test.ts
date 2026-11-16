import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import NewApplicationPageHost from '$lib/testing/NewApplicationPageHost.svelte';
import { STORAGE_KEY as CONNECTION_STORAGE_KEY } from '$lib/domain/ai-connection';
import { emptyJobTarget } from '$lib/domain/application';
import { johnDoeSampleProfile } from '$lib/cv/sample-profile';
import { PROFILE_STORAGE_KEY } from '$lib/domain/profile';
import { saveWizardDraft, WIZARD_DRAFT_STORAGE_KEY } from '$lib/job/wizard-draft';

vi.mock('$app/navigation', () => ({
	goto: vi.fn()
}));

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

function seedReadyStudio() {
	localStorage.setItem(
		CONNECTION_STORAGE_KEY,
		JSON.stringify({ kind: 'manual', provider: 'manual', status: 'manual' })
	);
	localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(johnDoeSampleProfile()));
	saveWizardDraft({
		step: 'company',
		jobUrl: 'https://example.com/jobs/platform',
		jobPaste: '',
		jobTitle: 'Platform Engineer',
		companyWebsite: '',
		companyNotes: '',
		job: emptyJobTarget({
			companyName: 'Acme Cloud',
			jobTitle: 'Platform Engineer',
			rawText: 'Acme Cloud is hiring a Platform Engineer.'
		}),
		facts: [],
		outputs: ['letter'],
		templateId: 'harvard-college',
		letterTemplateId: 'harvard-mcs',
		lang: 'en'
	});
}

beforeEach(() => {
	sessionStorage.removeItem(WIZARD_DRAFT_STORAGE_KEY);
});

afterEach(() => {
	sessionStorage.removeItem(WIZARD_DRAFT_STORAGE_KEY);
});

describe('new application page restore', () => {
	it('does not steal focus to the step heading when a saved draft is restored', async () => {
		seedReadyStudio();
		const restoreMotion = stubReducedMotion();
		try {
			await render(NewApplicationPageHost);
			await expect
				.poll(() => document.getElementById('wizard-step-heading')?.textContent)
				.toBe('Company');
			expect(document.activeElement?.id).not.toBe('wizard-step-heading');
		} finally {
			restoreMotion();
		}
	});
});
