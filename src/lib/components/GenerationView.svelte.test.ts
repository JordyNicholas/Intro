import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import axe from 'axe-core';
import GenerationView from './GenerationView.svelte';
import { formatAxeViolations, partitionAxeViolations } from '$lib/testing/axe';
import { GENERATION_FIXTURES } from '$lib/ui/generation-view.fixtures';
import { generationCopy, statusMessage, type GenerationViewModel } from '$lib/ui/generation-view';
import { emptyProfile } from '$lib/domain/profile';
import { coverMustHave } from '$lib/job/requirement-coverage';
import { tailorStatus } from '$lib/cv/tailor-schema';

async function mount(view: GenerationViewModel, lang: 'en' | 'pt' = 'en', onCancel?: () => void) {
	return render(GenerationView, { view, lang, onCancel });
}

async function expectAxeClean(container: HTMLElement) {
	const results = await axe.run(container);
	const { failing } = partitionAxeViolations(results.violations, [], {
		routeId: 'GenerationView'
	});
	expect(formatAxeViolations(failing), formatAxeViolations(failing)).toBe('');
	expect(failing).toEqual([]);
	expect(results.violations.some((row) => row.id === 'aria-input-field-name')).toBe(false);
	expect(results.violations.some((row) => row.id === 'aria-progressbar-name')).toBe(false);
}

describe('GenerationView', () => {
	it('renders marked unsupported claims from a span', async () => {
		const screen = await mount(GENERATION_FIXTURES.okMarked, 'en');
		const mark = screen.container.querySelector('mark.generation-claim');
		expect(mark?.textContent).toBe('cut incident time');
		expect(mark?.getAttribute('title')).toBe(generationCopy('en').unsupportedMark);
		await expect.element(screen.getByText('Summary')).toBeVisible();
		await expectAxeClean(screen.container);
	});

	it('lists span-less unsupported claims under the bilingual heading', async () => {
		const screen = await mount(GENERATION_FIXTURES.unsupportedList, 'pt');
		await expect
			.element(screen.getByRole('heading', { name: 'Sem respaldo no histórico' }))
			.toBeVisible();
		await expect.element(screen.getByText('Cut MTTR by 40%.')).toBeVisible();
		expect(screen.container.querySelector('mark')).toBeNull();
		await expectAxeClean(screen.container);
	});

	it('shows the M3 caution when source is fallback', async () => {
		const screen = await mount(GENERATION_FIXTURES.fallback, 'pt');
		const note = screen.container.querySelector('[data-generation="fallback"]');
		expect(note?.getAttribute('data-tone')).toBe('caution');
		expect(note?.textContent).toContain(generationCopy('pt').fallback);
		expect(note?.textContent).toContain(generationCopy('pt').noticeLabel);
		await expectAxeClean(screen.container);
	});

	it.each([
		['rateLimited', 'rate_limited'],
		['timeout', 'timeout'],
		['unauthorized', 'unauthorized'],
		['schemaInvalid', 'schema_invalid']
	] as const)('shows the %s message in EN and PT', async (fixture, code) => {
		const en = await mount(GENERATION_FIXTURES[fixture], 'en');
		expect(en.container.querySelector('[data-generation="status"]')?.textContent).toContain(
			statusMessage(code, 'en')
		);
		en.unmount();
		const pt = await mount(GENERATION_FIXTURES[fixture], 'pt');
		expect(pt.container.querySelector('[data-generation="status"]')?.textContent).toContain(
			statusMessage(code, 'pt')
		);
		await expectAxeClean(pt.container);
	});

	it('treats aborted as a neutral cancelled status', async () => {
		const pt = await mount(GENERATION_FIXTURES.aborted, 'pt');
		expect(pt.container.querySelector('[data-generation="status"]')?.textContent).toContain(
			'Geração cancelada'
		);
		expect(pt.container.querySelector('[data-generation="fallback"]')).toBeNull();
		const ptStep = pt.container.querySelector('[data-stage="tailor_cv"]');
		expect(ptStep?.getAttribute('data-stage-state')).toBe('cancelled');
		expect(ptStep?.getAttribute('data-tone')).toBe('neutral');
		expect(ptStep?.textContent).toContain('Cancelada');
		expect(ptStep?.textContent).not.toContain('Falhou');
		await expectAxeClean(pt.container);
		pt.unmount();

		const en = await mount(GENERATION_FIXTURES.aborted, 'en');
		const enStep = en.container.querySelector('[data-stage="tailor_cv"]');
		expect(enStep?.getAttribute('data-stage-state')).toBe('cancelled');
		expect(enStep?.getAttribute('data-tone')).toBe('neutral');
		expect(enStep?.textContent).toContain('Cancelled');
		expect(enStep?.textContent).not.toContain('Failed');
		await expectAxeClean(en.container);
	});

	it('maps an unknown code to the generic error and never shows the raw code', async () => {
		const screen = await mount(GENERATION_FIXTURES.unknown, 'en');
		const text = screen.container.querySelector('[data-generation="status"]')?.textContent ?? '';
		expect(text).toContain(statusMessage('unknown', 'en'));
		expect(text).not.toContain('provider_exploded');
		expect(
			screen.container.getAttribute('data-code') ??
				screen.container.querySelector('[data-code]')?.getAttribute('data-code')
		).toBeDefined();
		expect(
			screen.container.querySelector('[data-generation-view]')?.getAttribute('data-code')
		).toBe('unknown');
		await expectAxeClean(screen.container);
	});

	it('shows schema_repaired and truncated as per-section warnings', async () => {
		const screen = await mount(GENERATION_FIXTURES.warnings, 'en');
		expect(
			screen.container.querySelector('[data-generation-warning="schema_repaired"]')?.textContent
		).toContain(generationCopy('en').warning.schema_repaired);
		expect(
			screen.container.querySelector('[data-generation-warning="truncated"]')?.textContent
		).toContain(generationCopy('en').warning.truncated);
		await expectAxeClean(screen.container);
	});

	it('lists mustHave coverage from job × profile evidence, with icon plus text', async () => {
		const coverage = coverMustHave(
			{ mustHave: ['TypeScript', 'Kubernetes'] },
			emptyProfile({ skills: ['TypeScript', 'PostgreSQL'] })
		);
		expect(coverage).toEqual([
			expect.objectContaining({ requirement: 'TypeScript', status: 'covered' }),
			expect.objectContaining({ requirement: 'Kubernetes', status: 'gap' })
		]);
		const screen = await mount(
			{
				status: tailorStatus({ source: 'llm', code: null, coverage }),
				sections: [{ id: 'skills', title: 'Skills', content: 'TypeScript', claims: [] }],
				stages: [{ step: 'tailor_cv', state: 'ok' }]
			},
			'pt'
		);
		const list = screen.container.querySelector('[data-requirement-status-list]');
		await expect.element(screen.getByRole('heading', { name: 'Requisitos' })).toBeVisible();
		expect(list?.textContent).toContain('TypeScript');
		expect(list?.textContent).toContain('Kubernetes');
		expect(list?.textContent).toContain('Coberto');
		expect(list?.textContent).toContain('Em falta');
		expect(list?.textContent).toContain('TypeScript');
		expect(list?.querySelector('.requirement-row__icon')).not.toBeNull();
		expect(list?.querySelector('li[data-requirement="TypeScript"]')?.parentElement?.tagName).toBe(
			'UL'
		);
		await expectAxeClean(screen.container);
	});

	it('renders tailor_cv stage progress and cancels through the AbortController', async () => {
		const controller = new AbortController();
		const onCancel = vi.fn(() => controller.abort());
		const screen = await mount(GENERATION_FIXTURES.running, 'pt', onCancel);
		const step = screen.container.querySelector('[data-stage="tailor_cv"]');
		expect(step?.getAttribute('data-stage-state')).toBe('running');
		expect(step?.getAttribute('aria-current')).toBe('step');
		await expect.element(screen.getByText('Adaptar CV')).toBeVisible();
		const cancel = screen.getByRole('button', { name: 'Cancelar' });
		await cancel.click();
		expect(onCancel).toHaveBeenCalledOnce();
		expect(controller.signal.aborted).toBe(true);
		await expectAxeClean(screen.container);
	});
});
