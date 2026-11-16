import { expect, test, type Page } from '@playwright/test';
import {
	formatAxeViolations,
	formatOrphanSelectors,
	partitionAxeViolations
} from '../src/lib/testing/axe';
import { fitMapCopy } from '../src/lib/ui/fit-map-view';
import { runAxeOnPage } from './run-axe';

const JOB_TEXT = `Acme Cloud is hiring a Platform Engineer.

Requirements:
- TypeScript
- Kubernetes
- Node.js
`;

const PROFILE = {
	id: 'e2e-fit-profile',
	updatedAt: '2026-11-16T12:00:00.000Z',
	identity: {
		fullName: 'Jane Doe',
		headline: 'Platform Engineer',
		email: 'jane@example.com'
	},
	summary: 'Builds reliable platforms.',
	experience: [
		{
			id: 'e1',
			title: 'SWE',
			company: 'Acme Cloud',
			bullets: ['Shipped the billing API']
		}
	],
	education: [],
	skills: ['TypeScript', 'Node.js', 'C'],
	languages: ['English'],
	links: [],
	rawSources: [],
	needsUserInput: []
};

async function seedMapPath(page: Page) {
	await page.addInitScript(
		({ job, profile }) => {
			localStorage.setItem(
				'intro-ai-connection-v1',
				JSON.stringify({ kind: 'manual', provider: 'manual', status: 'manual' })
			);
			localStorage.setItem('intro-profile-v1', JSON.stringify(profile));
			sessionStorage.setItem(
				'intro-application-wizard-v1',
				JSON.stringify({
					draftVersion: 2,
					step: 'outputs',
					jobUrl: '',
					jobPaste: job,
					jobTitle: 'Platform Engineer',
					companyWebsite: '',
					companyNotes: '',
					job: {
						source: 'paste',
						rawText: job,
						companyName: 'Acme Cloud',
						jobTitle: 'Platform Engineer',
						keywords: []
					},
					facts: [],
					outputs: [],
					fit: false,
					templateId: 'harvard-college',
					letterTemplateId: 'harvard-mcs',
					lang: 'en',
					updatedAt: '2026-11-16T12:00:00.000Z'
				})
			);
		},
		{ job: JOB_TEXT, profile: PROFILE }
	);
}

test.describe('Fit map path', () => {
	test('creates a map-only application and shows covered and gap items', async ({ page }) => {
		await seedMapPath(page);
		await page.goto('/app/applications/new', { waitUntil: 'networkidle' });

		const fit = page.getByRole('checkbox', { name: 'Fit map' });
		await expect(fit).toBeVisible();
		await expect(fit).toBeEnabled();
		await expect(page.getByText('Coming soon')).toHaveCount(0);
		await fit.check();
		await page.getByRole('button', { name: 'Continue' }).click();

		await expect(page).toHaveURL(/\/app\/applications\/(?!new)[^/]+/, { timeout: 15_000 });
		const copy = fitMapCopy('en');
		await expect(page.getByRole('heading', { name: copy.title })).toBeVisible();

		const apps = await page.evaluate(() => {
			const raw = localStorage.getItem('intro-applications-v1');
			return raw
				? (JSON.parse(raw) as Array<{ outputs: string[]; fit?: { enabled: boolean } }>)
				: [];
		});
		expect(apps).toHaveLength(1);
		expect(apps[0]?.outputs).toEqual([]);
		expect(apps[0]?.fit?.enabled).toBe(true);

		const typescript = page.locator('[data-requirement-term="TypeScript"]');
		await expect(typescript).toHaveAttribute('data-requirement-status', 'covered');
		await expect(typescript.getByText(copy.covered)).toBeVisible();
		await expect(typescript.locator('[data-fit-quote]')).toHaveText('TypeScript');

		const node = page.locator('[data-requirement-term="Node.js"]');
		await expect(node).toHaveAttribute('data-requirement-status', 'covered');

		const kubernetes = page.locator('[data-requirement-term="Kubernetes"]');
		await expect(kubernetes).toHaveAttribute('data-requirement-status', 'gap');
		await expect(kubernetes.getByText(copy.gap)).toBeVisible();
		await expect(page.getByRole('link', { name: copy.editProfile }).first()).toBeVisible();

		const results = await runAxeOnPage(page);
		const { failing, orphanSelectors } = partitionAxeViolations(results.violations, [], {
			routeId: 'fit-map-desk'
		});
		expect(formatOrphanSelectors(orphanSelectors)).toBe('');
		expect(formatAxeViolations(failing), formatAxeViolations(failing)).toBe('');
		expect(failing).toEqual([]);
	});
});
