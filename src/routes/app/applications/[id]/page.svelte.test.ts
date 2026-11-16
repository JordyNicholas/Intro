import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import DeskPageHost from '$lib/testing/DeskPageHost.svelte';
import {
	APPLICATIONS_STORAGE_KEY,
	createApplication,
	emptyJobTarget
} from '$lib/domain/application';
import { STORAGE_KEY as CONNECTION_STORAGE_KEY } from '$lib/domain/ai-connection';
import { resetNotices, showNotice } from '$lib/ux/notice';
import { studioCopy } from '$lib/ux/studio-copy';
import { sourceTypeLabel } from '$lib/ux/source-type';

const deskParams = vi.hoisted(() => ({ id: '' }));

vi.mock('$app/state', () => ({
	page: {
		get params() {
			return deskParams;
		}
	}
}));

vi.mock('$app/navigation', () => ({
	goto: vi.fn()
}));

function seedDesk() {
	const app = createApplication({
		job: emptyJobTarget({
			source: 'paste',
			rawText: 'Acme Cloud is hiring a platform engineer for reliability work.',
			companyName: 'Acme Cloud',
			jobTitle: 'Platform Engineer',
			keywords: []
		}),
		outputs: ['letter'],
		companyFacts: [
			{
				id: 'fact-job-post',
				claim: 'Acme Cloud builds reliability tooling for operators who care about uptime.',
				sourceType: 'job_post',
				status: 'proposed'
			}
		]
	});
	deskParams.id = app.id;
	localStorage.setItem(
		CONNECTION_STORAGE_KEY,
		JSON.stringify({ kind: 'manual', provider: 'manual', status: 'manual' })
	);
	localStorage.setItem(APPLICATIONS_STORAGE_KEY, JSON.stringify([app]));
	return app;
}

beforeEach(() => {
	resetNotices();
	deskParams.id = '';
});

afterEach(() => {
	resetNotices();
});

describe('application desk page', () => {
	it('localizes sourceType and re-renders a shown notice when language toggles', async () => {
		seedDesk();
		showNotice({
			tone: 'ok',
			label: studioCopy('en').updated,
			message: studioCopy('en').profile.profileSaved,
			persist: true,
			localize: (c) => ({ label: c.updated, message: c.profile.profileSaved })
		});

		const screen = await render(DeskPageHost);
		await expect.element(screen.getByRole('heading', { name: 'Company facts' })).toBeVisible();
		const source = () => screen.container.querySelector('[data-fact-source="job_post"]');
		await expect
			.poll(() => source()?.textContent ?? '')
			.toContain(sourceTypeLabel('job_post', 'en'));
		expect(source()?.textContent).not.toMatch(/job_post/);
		await expect.element(screen.getByText('Profile saved.')).toBeVisible();

		await userEvent.click(screen.getByRole('button', { name: 'PT' }));
		await expect
			.poll(() => source()?.textContent ?? '')
			.toContain(sourceTypeLabel('job_post', 'pt'));
		await expect.element(screen.getByText('Perfil salvo.')).toBeVisible();
		await expect.element(screen.getByText('Atualizado')).toBeVisible();
		expect(screen.container.textContent).not.toContain('Profile saved.');
		expect(source()?.textContent).not.toMatch(/job_post/);
	});
});
