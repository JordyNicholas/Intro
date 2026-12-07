import { expect, test, type Page, type Route } from '@playwright/test';
import type { GenerationStage, GenerationStatus, TailorSection } from '../src/lib/cv/tailor-schema';
import {
	formatAxeViolations,
	formatOrphanSelectors,
	partitionAxeViolations
} from '../src/lib/testing/axe';
import {
	AXE_PAGE_ROUTES,
	AXE_ROUTE_EXCEPTIONS,
	axeManualStudioState
} from '../src/lib/testing/axe-routes';
import { studioCopy } from '../src/lib/ux/studio-copy';
import { runAxeOnPage } from './run-axe';

/**
 * QA — tela de resultado E-F2a (#103) lendo o envelope tailor_cv.
 * O endpoint Manual fornece o recibo; o restante da resposta usa dados sintéticos.
 */

const DESK = AXE_PAGE_ROUTES.find((route) => route.id === 'application-desk');
if (!DESK) throw new Error('application-desk is missing from AXE_PAGE_ROUTES');

const desk = studioCopy('en').desk;

const CONTENT = 'SWE at Acme Cloud. Shipped the billing API. Led a team of 40 engineers.';
const INVENTED = 'Led a team of 40 engineers.';

type CvEnvelope = {
	ok: boolean;
	via: 'llm' | 'deterministic';
	fallbackReason?: 'no_provider' | 'incomplete' | 'ungrounded' | 'error';
	html: string;
	lang: 'en';
	templateId: 'harvard-college';
	sections: TailorSection[];
	status: GenerationStatus;
	stages: GenerationStage[];
};

function envelope(partial: Partial<CvEnvelope>): CvEnvelope {
	return {
		ok: true,
		via: 'llm',
		html: '<p>Jane Doe — SWE at Acme Cloud.</p>',
		lang: 'en',
		templateId: 'harvard-college',
		sections: [],
		status: { source: 'llm', code: null, warnings: [] },
		stages: [{ step: 'tailor_cv', state: 'ok' }],
		...partial
	};
}

const SUCCESS_WITH_WARNING = envelope({
	sections: [
		{
			id: 'experience',
			title: 'Experience',
			content: CONTENT,
			claims: [
				{ text: 'Shipped the billing API.', supported: true, sourceRef: 'experience[0]' },
				{
					text: INVENTED,
					supported: false,
					span: {
						start: CONTENT.indexOf(INVENTED),
						end: CONTENT.indexOf(INVENTED) + INVENTED.length
					}
				},
				{ text: 'Certified Kubernetes Administrator', supported: false, span: null }
			]
		}
	],
	status: {
		source: 'llm',
		code: null,
		warnings: [{ kind: 'unsupported_claim', sectionId: 'experience', message: INVENTED }],
		coverage: [
			{ requirement: 'TypeScript', status: 'covered', quote: 'TypeScript' },
			{ requirement: 'Kubernetes', status: 'gap' }
		]
	}
});

const NO_PROVIDER = envelope({
	via: 'deterministic',
	fallbackReason: 'no_provider',
	sections: [{ id: 'experience', title: 'Experience', content: 'SWE at Acme Cloud.', claims: [] }],
	status: { source: 'fallback', code: null, warnings: [] },
	stages: [{ step: 'tailor_cv', state: 'fallback' }]
});

const SCHEMA_INVALID = envelope({
	via: 'deterministic',
	fallbackReason: 'incomplete',
	sections: [{ id: 'experience', title: 'Experience', content: 'SWE at Acme Cloud.', claims: [] }],
	status: { source: 'fallback', code: 'schema_invalid', warnings: [] },
	stages: [{ step: 'tailor_cv', state: 'fallback', errorCode: 'schema_invalid' }]
});

async function seed(page: Page) {
	await page.addInitScript((entries: Record<string, string>) => {
		for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, value);
	}, axeManualStudioState('light'));
}

async function mockCv(page: Page, body: CvEnvelope) {
	await page.route('**/api/generate/cv', async (route: Route) => {
		const response = await route.fetch();
		expect(response.ok()).toBe(true);
		const { draftApproval } = await response.json();
		await route.fulfill({
			status: 200,
			contentType: 'application/json',
			json: { ...body, draftApproval }
		});
	});
}

async function openDeskAndGenerate(page: Page) {
	await page.goto(DESK!.path, { waitUntil: 'networkidle' });
	await expect(page.getByRole('heading', { name: DESK!.readyHeading }).first()).toBeVisible();
	await page.getByRole('button', { name: desk.generateCv }).click();
}

const cvView = (page: Page) => page.locator('[data-generation-view]').first();

test.describe('tela de resultado E-F2a (tailor_cv)', () => {
	test('sucesso: seções + aviso unsupported_claim visível', async ({ page }) => {
		await seed(page);
		await mockCv(page, SUCCESS_WITH_WARNING);
		await openDeskAndGenerate(page);

		const view = cvView(page);
		await expect(view).toHaveAttribute('data-source', 'llm', { timeout: 15_000 });
		await expect(view).toHaveAttribute('data-code', 'ok');
		await expect(view.locator('[data-generation-section="experience"]')).toContainText(
			'Shipped the billing API.'
		);
		await expect(view.locator('[data-generation-warning="unsupported_claim"]')).toContainText(
			/not supported by the record/i
		);
		await expect(view.locator('mark.generation-claim')).toHaveText(INVENTED);
		await expect(view.locator('[data-generation="unsupported-list"]')).toContainText(
			'Certified Kubernetes Administrator'
		);
		const coverage = view.locator('[data-requirement-status-list]');
		await expect(coverage).toContainText('TypeScript');
		await expect(coverage).toContainText('Covered');
		await expect(coverage).toContainText('Kubernetes');
		await expect(coverage).toContainText('Gap');
		await expect(view.locator('[data-generation="fallback"]')).toHaveCount(0);
		await expect(view.locator('[data-stage="tailor_cv"]')).toHaveAttribute(
			'data-stage-state',
			'ok'
		);
	});

	test('no_provider: aviso de rascunho básico sem conexão', async ({ page }) => {
		await seed(page);
		await mockCv(page, NO_PROVIDER);
		await openDeskAndGenerate(page);

		const view = cvView(page);
		await expect(view).toHaveAttribute('data-source', 'fallback', { timeout: 15_000 });
		await expect(view.locator('[data-generation="fallback"]')).toContainText(/Basic draft/i);
		await expect(
			page.locator('.status-note[data-tone="ok"]').filter({ hasText: /no AI connection/i })
		).toBeVisible();
		await expect(page.locator('[data-tone="fail"]')).toHaveCount(0);
	});

	test('aborted: cancelar mostra estado neutro, não erro', async ({ page }) => {
		await seed(page);
		await page.route('**/api/generate/cv', () => new Promise(() => {}));
		await openDeskAndGenerate(page);

		const cancel = page
			.locator('[data-generation="cancel"]')
			.getByRole('button', { name: /Cancel/i });
		await expect(cancel).toBeVisible();
		await cancel.click();

		const view = cvView(page);
		await expect(view).toHaveAttribute('data-code', 'aborted', { timeout: 15_000 });
		const status = view.locator('[data-generation="status"]');
		await expect(status).toContainText('Generation cancelled');
		await expect(status).toHaveAttribute('data-tone', 'caution');
		await expect(status).toHaveAttribute('role', 'status');
		const stage = view.locator('[data-stage="tailor_cv"]');
		await expect(stage).toHaveAttribute('data-stage-state', 'cancelled');
		await expect(stage).toHaveAttribute('data-tone', 'neutral');
		await expect(view.locator('[data-generation="fallback"]')).toHaveCount(0);
		await expect(page.locator('[data-tone="fail"]')).toHaveCount(0);
	});

	test('schema_invalid: mensagem de resposta inutilizável + rascunho básico', async ({ page }) => {
		await seed(page);
		await mockCv(page, SCHEMA_INVALID);
		await openDeskAndGenerate(page);

		const view = cvView(page);
		await expect(view).toHaveAttribute('data-code', 'schema_invalid', { timeout: 15_000 });
		await expect(view.locator('[data-generation="status"]')).toContainText(
			"The AI response wasn't usable. Showing the basic draft."
		);
		await expect(view.locator('[data-generation="fallback"]')).toBeVisible();
		await expect(view.locator('[data-stage="tailor_cv"]')).toHaveAttribute(
			'data-stage-state',
			'fallback'
		);
	});

	test('axe: tela de resultado sem violações serious/critical', async ({ page }) => {
		await seed(page);
		await mockCv(page, SUCCESS_WITH_WARNING);
		await openDeskAndGenerate(page);
		await expect(cvView(page)).toHaveAttribute('data-source', 'llm', { timeout: 15_000 });
		await expect(cvView(page).locator('mark.generation-claim')).toBeVisible();

		const results = await runAxeOnPage(page);
		const { failing, orphanSelectors } = partitionAxeViolations(
			results.violations,
			AXE_ROUTE_EXCEPTIONS,
			{
				routeId: DESK!.id,
				theme: 'light'
			}
		);
		expect(formatOrphanSelectors(orphanSelectors)).toBe('');
		// partitionAxeViolations only keeps serious/critical impacts.
		expect(formatAxeViolations(failing), formatAxeViolations(failing)).toBe('');
		expect(failing).toEqual([]);
	});
});
