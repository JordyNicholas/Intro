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
import { PROFILE_STORAGE_KEY, emptyProfile } from '$lib/domain/profile';
import { resetNotices, showNotice } from '$lib/ux/notice';
import { studioCopy } from '$lib/ux/studio-copy';
import { sourceTypeLabel } from '$lib/ux/source-type';
import { fitMapCopy } from '$lib/ui/fit-map-view';
import { jobSourceHash } from '$lib/ui/jobspec-view';

const deskParams = vi.hoisted(() => ({ id: '' }));

vi.mock('$app/state', () => ({
	page: {
		get params() {
			return deskParams;
		},
		url: new URL('http://localhost/app/applications/test')
	}
}));

vi.mock('$app/navigation', () => ({
	beforeNavigate: vi.fn(),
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
		await userEvent.click(screen.getByRole('button', { name: 'Company context', exact: true }));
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

	it('renders a fit map with citations when the application selected the map', async () => {
		const job = emptyJobTarget({
			source: 'paste',
			rawText: 'Acme Cloud is hiring a Platform Engineer who uses TypeScript and Kubernetes.',
			companyName: 'Acme Cloud',
			jobTitle: 'Platform Engineer',
			keywords: []
		});
		const app = createApplication({
			job,
			outputs: [],
			fit: true,
			jobSpec: {
				mustHave: ['TypeScript', 'Kubernetes'],
				keywords: [],
				excerpt: job.rawText,
				edited: true,
				sourceHash: jobSourceHash(job.rawText)
			}
		});
		deskParams.id = app.id;
		localStorage.setItem(
			CONNECTION_STORAGE_KEY,
			JSON.stringify({ kind: 'manual', provider: 'manual', status: 'manual' })
		);
		localStorage.setItem(APPLICATIONS_STORAGE_KEY, JSON.stringify([app]));
		localStorage.setItem(
			PROFILE_STORAGE_KEY,
			JSON.stringify(
				emptyProfile({
					id: 'desk-profile',
					identity: { fullName: 'Jordan Example' },
					skills: ['TypeScript']
				})
			)
		);
		const screen = await render(DeskPageHost);
		const en = fitMapCopy('en');
		await expect.element(screen.getByRole('heading', { name: en.title })).toBeVisible();
		const covered = screen.container.querySelector('[data-requirement-term="TypeScript"]');
		expect(covered?.getAttribute('data-requirement-status')).toBe('covered');
		expect(covered?.querySelector('[data-fit-quote]')?.textContent).toBe('TypeScript');
		const gap = screen.container.querySelector('[data-requirement-term="Kubernetes"]');
		expect(gap?.getAttribute('data-requirement-status')).toBe('gap');
		expect(gap?.textContent).toContain('Not found in profile');
		expect(gap?.querySelector('a')?.getAttribute('href')).toContain('/app/profile');
	});

	it('blocks CV generation on an empty posting and keeps recovery reachable', async () => {
		const app = createApplication({
			job: emptyJobTarget({
				source: 'paste',
				rawText: '',
				companyName: 'Acme Cloud',
				jobTitle: 'Platform Engineer',
				keywords: []
			}),
			outputs: ['cv'],
			fit: true
		});
		deskParams.id = app.id;
		localStorage.setItem(
			CONNECTION_STORAGE_KEY,
			JSON.stringify({ kind: 'manual', provider: 'manual', status: 'manual' })
		);
		localStorage.setItem(APPLICATIONS_STORAGE_KEY, JSON.stringify([app]));
		localStorage.setItem(
			PROFILE_STORAGE_KEY,
			JSON.stringify(
				emptyProfile({
					id: 'desk-profile',
					identity: { fullName: 'Jordan Example' },
					skills: ['TypeScript']
				})
			)
		);
		const screen = await render(DeskPageHost);
		const en = fitMapCopy('en');
		await expect.element(screen.getByText(en.emptyJdTitle)).toBeVisible();
		expect(screen.container.querySelector('[data-requirement-term]')).toBeNull();
		await userEvent.click(screen.getByRole('button', { name: 'Company context', exact: true }));
		await expect.element(screen.getByRole('heading', { name: 'Company facts' })).toBeVisible();
		await expect
			.element(screen.getByText('Update job description', { exact: true }).first())
			.toBeVisible();
		await userEvent.click(screen.getByRole('button', { name: 'Review Fit' }));
		await expect.element(screen.getByRole('button', { name: 'Draft', exact: true })).toBeDisabled();
	});

	it('explains what to fill when the profile has no evidence', async () => {
		const job = emptyJobTarget({
			source: 'paste',
			rawText: 'Acme Cloud is hiring a TypeScript engineer.',
			companyName: 'Acme Cloud',
			jobTitle: 'Platform Engineer',
			keywords: []
		});
		const app = createApplication({
			job,
			outputs: [],
			fit: true,
			jobSpec: {
				mustHave: ['TypeScript'],
				keywords: [],
				excerpt: job.rawText,
				edited: true,
				sourceHash: jobSourceHash(job.rawText)
			}
		});
		deskParams.id = app.id;
		localStorage.setItem(
			CONNECTION_STORAGE_KEY,
			JSON.stringify({ kind: 'manual', provider: 'manual', status: 'manual' })
		);
		localStorage.setItem(APPLICATIONS_STORAGE_KEY, JSON.stringify([app]));
		localStorage.setItem(
			PROFILE_STORAGE_KEY,
			JSON.stringify(
				emptyProfile({
					id: 'identity-only',
					identity: { fullName: 'Jordan Example', headline: 'TypeScript' }
				})
			)
		);
		const screen = await render(DeskPageHost);
		const en = fitMapCopy('en');
		await expect.element(screen.getByText(en.emptyProfileTitle)).toBeVisible();
		await expect.element(screen.getByText(en.emptyProfileBody)).toBeVisible();
		expect(screen.container.querySelector('[data-requirement-term]')).toBeNull();
	});
});
