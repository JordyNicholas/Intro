import { describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import axe from 'axe-core';
import FitMapView from './FitMapView.svelte';
import { formatAxeViolations, partitionAxeViolations } from '$lib/testing/axe';
import { emptyJobTarget, type ApplicationJobSpec, type JobTarget } from '$lib/domain/application';
import { emptyProfile, type Profile } from '$lib/domain/profile';
import { jobSourceHash } from '$lib/ui/jobspec-view';
import { fitMapCopy, type FitMapViewLang } from '$lib/ui/fit-map-view';

const APP_ID = 'fit-app';

function jobWithText(rawText: string): JobTarget {
	return emptyJobTarget({
		source: 'paste',
		rawText,
		companyName: 'Acme Cloud',
		jobTitle: 'Platform Engineer',
		keywords: []
	});
}

function specFor(job: JobTarget, mustHave: string[], keywords: string[] = []): ApplicationJobSpec {
	return {
		mustHave,
		keywords,
		excerpt: job.rawText.slice(0, 200),
		edited: true,
		sourceHash: jobSourceHash(job.rawText)
	};
}

function person(partial: Parameters<typeof emptyProfile>[0] = {}): Profile {
	return emptyProfile({ id: 'profile-jordan', ...partial });
}

async function mount(opts: {
	job?: JobTarget;
	jobSpec?: ApplicationJobSpec | null;
	profile?: Profile | null;
	lang?: FitMapViewLang;
	onReady?: () => void;
}) {
	const job =
		opts.job ??
		jobWithText(
			'Acme Cloud is hiring a Platform Engineer. node of the graph. C-level. R&D. go-to-market.'
		);
	return render(FitMapView, {
		job,
		jobSpec:
			opts.jobSpec ?? specFor(job, ['TypeScript', 'GraphQL client', 'Node.js'], ['Kubernetes']),
		profile:
			opts.profile === undefined
				? person({
						skills: ['TypeScript', 'Node.js', 'C'],
						experience: [
							{
								id: 'exp-1',
								title: 'Engineer',
								company: 'Acme Cloud',
								bullets: ['Wrote GraphQL resolvers.']
							}
						]
					})
				: opts.profile,
		lang: opts.lang ?? 'en',
		applicationId: APP_ID,
		onReady: opts.onReady
	});
}

async function expectAxeClean(container: HTMLElement, routeId: string) {
	const results = await axe.run(container);
	const { failing } = partitionAxeViolations(results.violations, [], { routeId });
	expect(formatAxeViolations(failing), formatAxeViolations(failing)).toBe('');
	expect(failing).toEqual([]);
}

describe('FitMapView', () => {
	it('shows covered citations, partial, and a gap with an edit-profile action', async () => {
		const onReady = vi.fn();
		const profile = person({
			skills: ['TypeScript', 'Node.js', 'C'],
			experience: [
				{
					id: 'exp-1',
					title: 'Engineer',
					company: 'Acme Cloud',
					bullets: ['Wrote GraphQL resolvers.']
				}
			]
		});
		const screen = await mount({ profile, onReady });
		const en = fitMapCopy('en');
		await expect.element(screen.getByRole('heading', { name: en.title })).toBeVisible();
		await expect.element(screen.getByText(en.provenance)).toBeVisible();
		expect(onReady).toHaveBeenCalled();

		const covered = screen.container.querySelector('[data-requirement-term="TypeScript"]');
		expect(covered?.getAttribute('data-requirement-status')).toBe('covered');
		expect(covered?.textContent).toContain(en.covered);
		expect(covered?.querySelector('[data-fit-quote]')?.textContent).toBe('TypeScript');
		expect(profile.skills.join(' ')).toContain(
			covered?.querySelector('[data-fit-quote]')?.textContent ?? ''
		);

		const node = screen.container.querySelector('[data-requirement-term="Node.js"]');
		expect(node?.getAttribute('data-requirement-status')).toBe('covered');
		expect(node?.querySelector('[data-fit-quote]')?.textContent).toBe('Node.js');

		const partial = screen.container.querySelector('[data-requirement-term="GraphQL client"]');
		expect(partial?.getAttribute('data-requirement-status')).toBe('partial');
		expect(partial?.textContent).toContain(en.partial);
		expect(partial?.querySelector('[data-fit-quote]')?.textContent).toBe('Wrote GraphQL resolvers');

		const gap = screen.container.querySelector('[data-requirement-term="Kubernetes"]');
		expect(gap?.getAttribute('data-requirement-status')).toBe('gap');
		expect(gap?.textContent).toContain(en.gap);
		expect(gap?.querySelector('[data-fit-quote]')).toBeNull();
		const gapLink = gap?.querySelector('a');
		expect(gapLink?.getAttribute('href')).toContain('/app/profile');
		expect(gapLink?.getAttribute('href')).toContain(APP_ID);
		expect(gapLink?.textContent).toBe(en.editProfile);

		expect(screen.container.textContent).not.toContain('node of the graph');
		expect(screen.container.textContent).not.toContain('C-level');
		expect(screen.container.textContent).not.toContain('R&D');
		expect(screen.container.textContent).not.toContain('go-to-market');
		await expectAxeClean(screen.container, 'FitMapView');
	});

	it('shows an empty state for a blank job post, not a zeroed map', async () => {
		const job = jobWithText('');
		const screen = await mount({
			job,
			jobSpec: specFor(job, ['TypeScript'], ['Kubernetes']),
			profile: person({ skills: ['TypeScript'] })
		});
		const en = fitMapCopy('en');
		await expect.element(screen.getByText(en.emptyJdTitle)).toBeVisible();
		await expect.element(screen.getByText(en.emptyJdBody)).toBeVisible();
		expect(screen.container.querySelector('[data-fit-map-empty="jd_empty"]')).not.toBeNull();
		expect(screen.container.querySelector('[data-requirement-term]')).toBeNull();
		expect(screen.container.querySelector('[data-requirement-status="gap"]')).toBeNull();
		await expectAxeClean(screen.container, 'FitMapView-jd-empty');
	});

	it('shows an empty state when the profile has no evidence, not a zeroed map', async () => {
		const job = jobWithText('Acme Cloud is hiring a Platform Engineer who knows TypeScript.');
		const screen = await mount({
			job,
			jobSpec: specFor(job, ['TypeScript']),
			profile: person({
				identity: {
					fullName: 'Jordan Example',
					email: 'jordan@example.com',
					headline: 'TypeScript'
				}
			})
		});
		const en = fitMapCopy('en');
		await expect.element(screen.getByText(en.emptyProfileTitle)).toBeVisible();
		await expect.element(screen.getByText(en.emptyProfileBody)).toBeVisible();
		expect(screen.container.querySelector('[data-fit-map-empty="profile_empty"]')).not.toBeNull();
		expect(screen.container.querySelector('[data-requirement-term]')).toBeNull();
		const edit = screen.getByRole('link', { name: en.editProfile });
		await expect.element(edit).toBeVisible();
		expect(edit.element().getAttribute('href')).toContain('/app/profile');
		await userEvent.tab();
		expect(document.activeElement).toBe(edit.element());
		await expectAxeClean(screen.container, 'FitMapView-profile-empty');
	});

	it('renders Portuguese status labels and empty-state copy', async () => {
		const job = jobWithText('');
		const empty = await mount({
			job,
			jobSpec: specFor(job, ['TypeScript']),
			profile: person({ skills: ['TypeScript'] }),
			lang: 'pt'
		});
		const pt = fitMapCopy('pt');
		await expect.element(empty.getByRole('heading', { name: pt.title })).toBeVisible();
		await expect.element(empty.getByText(pt.emptyJdTitle)).toBeVisible();
		empty.unmount();

		const ready = await mount({ lang: 'pt' });
		expect(
			ready.container.querySelector('[data-requirement-status="covered"]')?.textContent
		).toContain(pt.covered);
		expect(
			ready.container.querySelector('[data-requirement-status="partial"]')?.textContent
		).toContain(pt.partial);
		expect(ready.container.querySelector('[data-requirement-status="gap"]')?.textContent).toContain(
			pt.gap
		);
		await expect.element(ready.getByText(pt.provenance)).toBeVisible();
	});

	it('stays axe-clean at 320px', async () => {
		await page.viewport(320, 568);
		const screen = await mount({});
		await expect
			.element(screen.getByRole('heading', { name: fitMapCopy('en').title }))
			.toBeVisible();
		expect(screen.container.querySelector('[data-requirement-status="covered"]')).not.toBeNull();
		await expectAxeClean(screen.container, 'FitMapView-320');
		await page.viewport(1280, 800);
	});
});
