import { describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import axe from 'axe-core';
import JobSpecView from './JobSpecView.svelte';
import { formatAxeViolations, partitionAxeViolations } from '$lib/testing/axe';
import { AXE_JOBSPEC_NARROW_VIEWPORT } from '$lib/testing/axe-routes';
import { JOBSPEC_FIXTURES } from '$lib/ui/jobspec-view.fixtures';
import {
	JOBSPEC_KEYWORD_CHARS,
	jobSourceHash,
	jobspecCopy,
	type JobSpecLang
} from '$lib/ui/jobspec-view';
import type { ApplicationJobSpec, JobTarget } from '$lib/domain/application';

async function mount(
	job: JobTarget,
	jobSpec: ApplicationJobSpec | null,
	lang: JobSpecLang = 'en',
	onSave?: (spec: ApplicationJobSpec) => void
) {
	return render(JobSpecView, { job, jobSpec, lang, onSave });
}

async function expectAxeClean(container: HTMLElement, routeId: string) {
	const results = await axe.run(container);
	const { failing } = partitionAxeViolations(results.violations, [], { routeId });
	expect(formatAxeViolations(failing), formatAxeViolations(failing)).toBe('');
	expect(failing).toEqual([]);
}

describe('JobSpecView', () => {
	it('renders posting-requirement chips, counters, and bilingual lead copy', async () => {
		const screen = await mount(JOBSPEC_FIXTURES.edited.job, JOBSPEC_FIXTURES.edited.jobSpec);
		const en = jobspecCopy('en');
		await expect.element(screen.getByRole('heading', { name: en.title })).toBeVisible();
		await expect.element(screen.getByText(en.lead)).toBeVisible();
		await expect.element(page.getByText(en.count(3, 30))).toBeVisible();
		expect(screen.container.querySelector('[data-jobspec="stale"]')).toBeNull();
		await expectAxeClean(screen.container, 'JobSpecView');
		screen.unmount();

		const pt = await mount(JOBSPEC_FIXTURES.edited.job, JOBSPEC_FIXTURES.edited.jobSpec, 'pt');
		await expect.element(pt.getByText(jobspecCopy('pt').lead)).toBeVisible();
		await expect.element(pt.getByRole('heading', { name: jobspecCopy('pt').title })).toBeVisible();
		expect(pt.container.querySelector('[data-jobspec="stale"]')).toBeNull();
	});

	it('adds a keyword chip and validates client limits', async () => {
		const onSave = vi.fn();
		const screen = await mount(
			JOBSPEC_FIXTURES.edited.job,
			JOBSPEC_FIXTURES.edited.jobSpec,
			'en',
			onSave
		);
		const field = screen.getByRole('textbox', { name: jobspecCopy('en').keywordField });
		await userEvent.fill(field, 'TypeScript');
		await userEvent.click(screen.getByRole('button', { name: jobspecCopy('en').addKeyword }));
		expect(onSave).toHaveBeenCalled();
		const saved = onSave.mock.calls.at(-1)?.[0] as ApplicationJobSpec;
		expect(saved.keywords).toContain('TypeScript');
		expect(saved.edited).toBe(true);
		await expect.element(page.getByText(jobspecCopy('en').count(4, 30))).toBeVisible();

		await userEvent.fill(field, 'x'.repeat(JOBSPEC_KEYWORD_CHARS + 1));
		await userEvent.click(screen.getByRole('button', { name: jobspecCopy('en').addKeyword }));
		await expect
			.element(screen.getByText(jobspecCopy('en').tooLong(JOBSPEC_KEYWORD_CHARS)))
			.toBeVisible();
	});

	it('shows the stale posting warning and confirms re-derive in a Dialog', async () => {
		const onSave = vi.fn();
		const screen = await mount(
			JOBSPEC_FIXTURES.staleEdited.job,
			JOBSPEC_FIXTURES.staleEdited.jobSpec,
			'en',
			onSave
		);
		const en = jobspecCopy('en');
		await expect.element(screen.getByText(en.stale)).toBeVisible();
		await userEvent.click(screen.getByRole('button', { name: en.rederive }));
		const dialog = page.getByRole('dialog', { name: en.rederiveTitle });
		await expect.element(dialog).toBeVisible();
		await expect.element(page.getByText(en.rederiveDescription)).toBeVisible();

		await userEvent.click(page.getByRole('button', { name: en.cancel }));
		await expect.poll(() => document.querySelector('[role="dialog"]')).toBeNull();
		expect(onSave).not.toHaveBeenCalled();
		expect(JOBSPEC_FIXTURES.staleEdited.jobSpec.keywords).toContain('hand-edited');

		await userEvent.click(screen.getByRole('button', { name: en.rederive }));
		await userEvent.click(page.getByRole('button', { name: en.rederiveConfirm, exact: true }));
		await expect.poll(() => document.querySelector('[role="dialog"]')).toBeNull();
		expect(onSave).toHaveBeenCalled();
		const saved = onSave.mock.calls.at(-1)?.[0] as ApplicationJobSpec;
		expect(saved.edited).toBe(false);
		expect(saved.sourceHash).toBe(jobSourceHash(JOBSPEC_FIXTURES.staleEdited.job.rawText));
		expect(saved.keywords).not.toContain('hand-edited');
		await expect.poll(() => screen.container.querySelector('[data-jobspec="stale"]')).toBeNull();
	});

	it('re-derives in silence when the posting changed and edited is false', async () => {
		const onSave = vi.fn();
		await mount(
			JOBSPEC_FIXTURES.staleUnedited.job,
			JOBSPEC_FIXTURES.staleUnedited.jobSpec,
			'en',
			onSave
		);
		await expect.poll(() => onSave.mock.calls.length).toBeGreaterThan(0);
		const saved = onSave.mock.calls.at(-1)?.[0] as ApplicationJobSpec;
		expect(saved.edited).toBe(false);
		expect(saved.sourceHash).toBe(jobSourceHash(JOBSPEC_FIXTURES.staleUnedited.job.rawText));
		expect(document.body.textContent).not.toContain(jobspecCopy('en').stale);
	});

	it('stays axe-clean at 414px, including the stale warning', async () => {
		await page.viewport(AXE_JOBSPEC_NARROW_VIEWPORT.width, AXE_JOBSPEC_NARROW_VIEWPORT.height);
		const screen = await mount(
			JOBSPEC_FIXTURES.staleEdited.job,
			JOBSPEC_FIXTURES.staleEdited.jobSpec
		);
		await expect.element(screen.getByText(jobspecCopy('en').stale)).toBeVisible();
		await expectAxeClean(screen.container, 'JobSpecView-414');
		screen.unmount();

		const empty = await mount(JOBSPEC_FIXTURES.empty.job, JOBSPEC_FIXTURES.empty.jobSpec);
		await expectAxeClean(empty.container, 'JobSpecView-414-empty');
		await page.viewport(1280, 800);
	});
});
