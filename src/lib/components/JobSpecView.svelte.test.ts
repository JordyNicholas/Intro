import { describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import axe from 'axe-core';
import JobSpecView from './JobSpecView.svelte';
import { formatAxeViolations, partitionAxeViolations } from '$lib/testing/axe';
import { AXE_JOBSPEC_NARROW_VIEWPORT } from '$lib/testing/axe-routes';
import { fnv1aHexUtf16 } from '$lib/ai/prompts/hash';
import { JOBSPEC_FIXTURES } from '$lib/ui/jobspec-view.fixtures';
import {
	JOBSPEC_EXCERPT_CHARS,
	JOBSPEC_KEYWORD_CHARS,
	JOBSPEC_KEYWORD_MAX,
	JOBSPEC_MUST_HAVE_MAX,
	jobSourceHash,
	jobspecCopy,
	type JobSpecLang
} from '$lib/ui/jobspec-view';
import type { ApplicationJobSpec, JobTarget } from '$lib/domain/application';

async function mount(
	job: JobTarget,
	jobSpec: ApplicationJobSpec | null,
	lang: JobSpecLang = 'en',
	onSave?: (spec: ApplicationJobSpec, applicationId: string) => void,
	applicationId = 'app-a'
) {
	return render(JobSpecView, {
		applicationId,
		job,
		jobSpec,
		lang,
		onSave,
		updatedNoticeMs: 60_000
	});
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
		const screen = await mount(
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
		const notice = screen.container.querySelector('[data-jobspec="updated"]');
		expect(notice?.getAttribute('aria-live')).toBe('polite');
		expect(notice?.textContent).toBe(jobspecCopy('en').updated);
		await expect
			.element(screen.getByText(jobspecCopy('en').updated, { exact: true }))
			.toBeVisible();
		const dismiss = screen.getByRole('button', { name: jobspecCopy('en').dismissUpdated });
		await expect.element(dismiss).toBeVisible();

		const keyword = screen.getByRole('textbox', { name: jobspecCopy('en').keywordField });
		await userEvent.fill(keyword, 'uptime-slo');
		await userEvent.click(screen.getByRole('button', { name: jobspecCopy('en').addKeyword }));
		await expect
			.element(screen.getByText(jobspecCopy('en').updated, { exact: true }))
			.toBeVisible();

		await userEvent.click(dismiss);
		await expect.poll(() => document.activeElement?.id).toBe('jobspec-heading');
		expect(document.activeElement).not.toBe(document.body);
		expect(screen.container.querySelector('[data-jobspec="updated"]')?.textContent?.trim()).toBe(
			''
		);
		expect(screen.container.querySelector('[data-jobspec="updated"]')).not.toBeNull();
		expect(
			[...screen.container.querySelectorAll('button')].some((btn) =>
				btn.textContent?.includes(jobspecCopy('en').dismissUpdated)
			)
		).toBe(false);
		screen.unmount();

		const pt = await mount(
			JOBSPEC_FIXTURES.staleUnedited.job,
			JOBSPEC_FIXTURES.staleUnedited.jobSpec,
			'pt'
		);
		await expect.element(pt.getByText(jobspecCopy('pt').updated, { exact: true })).toBeVisible();
		await expect
			.element(pt.getByRole('button', { name: jobspecCopy('pt').dismissUpdated }))
			.toBeVisible();
		expect(pt.container.querySelector('[data-jobspec="updated"]')?.getAttribute('aria-live')).toBe(
			'polite'
		);
	});

	it('pauses the updated-notice timer while hovered or focused, including when only one leaves', async () => {
		const screen = await mount(
			JOBSPEC_FIXTURES.staleUnedited.job,
			JOBSPEC_FIXTURES.staleUnedited.jobSpec
		);
		await expect
			.element(screen.getByText(jobspecCopy('en').updated, { exact: true }))
			.toBeVisible();
		const wrap = screen.container.querySelector('[data-jobspec-updated]') as HTMLElement;
		const dismiss = screen
			.getByRole('button', { name: jobspecCopy('en').dismissUpdated })
			.element();
		expect(wrap.dataset.noticePaused).toBe('false');

		wrap.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
		await expect.poll(() => wrap.dataset.noticePaused).toBe('true');
		wrap.dispatchEvent(new MouseEvent('mouseleave', { bubbles: true }));
		await expect.poll(() => wrap.dataset.noticePaused).toBe('false');

		dismiss.focus();
		await expect.poll(() => wrap.dataset.noticePaused).toBe('true');
		dismiss.blur();
		await expect.poll(() => wrap.dataset.noticePaused).toBe('false');

		wrap.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
		dismiss.focus();
		wrap.dispatchEvent(new MouseEvent('mouseleave', { bubbles: true }));
		await expect.poll(() => wrap.dataset.noticePaused).toBe('true');
	});

	it('persists a UTF-8 sourceHash on an edited spec so the encoding migration does not repeat', async () => {
		const onSave = vi.fn();
		const raw = JOBSPEC_FIXTURES.edited.job.rawText;
		const stored = {
			...JOBSPEC_FIXTURES.edited.jobSpec,
			sourceHash: fnv1aHexUtf16(raw)
		};
		expect(stored.sourceHash).not.toBe(jobSourceHash(raw));
		const screen = await mount(JOBSPEC_FIXTURES.edited.job, stored, 'en', onSave);
		await expect.poll(() => onSave.mock.calls.length).toBeGreaterThan(0);
		const saved = onSave.mock.calls.at(-1)?.[0] as ApplicationJobSpec;
		expect(saved.edited).toBe(true);
		expect(saved.keywords).toEqual(stored.keywords);
		expect(saved.sourceHash).toBe(jobSourceHash(raw));
		expect(screen.container.querySelector('[data-jobspec="stale"]')).toBeNull();
		expect(screen.container.querySelector('[data-jobspec="updated"]')?.textContent?.trim()).toBe(
			''
		);
	});

	it('saves the excerpt on blur and keeps a 2000-character clip from jumping the caret', async () => {
		const onSave = vi.fn();
		const screen = await mount(
			JOBSPEC_FIXTURES.edited.job,
			JOBSPEC_FIXTURES.edited.jobSpec,
			'en',
			onSave
		);
		const excerpt = screen.getByRole('textbox', { name: jobspecCopy('en').excerpt });
		await userEvent.fill(excerpt, 'Northwind Labs excerpt after edit.');
		expect(onSave).not.toHaveBeenCalled();
		await userEvent.click(screen.getByRole('textbox', { name: jobspecCopy('en').keywordField }));
		expect(onSave).toHaveBeenCalled();
		const saved = onSave.mock.calls.at(-1)?.[0] as ApplicationJobSpec;
		expect(saved.excerpt).toBe('Northwind Labs excerpt after edit.');
		expect(saved.edited).toBe(true);

		onSave.mockClear();
		const overflow = `start-${'e'.repeat(JOBSPEC_EXCERPT_CHARS)}`;
		await userEvent.fill(excerpt, overflow);
		const field = excerpt.element() as HTMLTextAreaElement;
		expect(field.value).toHaveLength(JOBSPEC_EXCERPT_CHARS);
		expect(field.selectionStart).toBeLessThanOrEqual(JOBSPEC_EXCERPT_CHARS);
		expect(field.selectionStart).not.toBe(0);
		await userEvent.click(screen.getByRole('textbox', { name: jobspecCopy('en').keywordField }));
		const clipped = onSave.mock.calls.at(-1)?.[0] as ApplicationJobSpec;
		expect(clipped.excerpt).toHaveLength(JOBSPEC_EXCERPT_CHARS);
	});

	it('writes a pending excerpt onto A and leaves B untouched when app.id switches', async () => {
		const onSave = vi.fn();
		const excerptA = 'Typed in application A before navigating.';
		const a = await mount(
			JOBSPEC_FIXTURES.edited.job,
			JOBSPEC_FIXTURES.edited.jobSpec,
			'en',
			onSave,
			'app-a'
		);
		await userEvent.fill(a.getByRole('textbox', { name: jobspecCopy('en').excerpt }), excerptA);
		expect(onSave).not.toHaveBeenCalled();
		a.unmount();
		expect(onSave).toHaveBeenCalled();
		const [specA, idA] = onSave.mock.calls.at(-1) as [ApplicationJobSpec, string];
		expect(idA).toBe('app-a');
		expect(specA.excerpt).toBe(excerptA);

		onSave.mockClear();
		const b = await mount(
			JOBSPEC_FIXTURES.derived.job,
			JOBSPEC_FIXTURES.derived.jobSpec,
			'en',
			onSave,
			'app-b'
		);
		expect(onSave.mock.calls.every(([, id]) => id === 'app-b')).toBe(true);
		expect(onSave.mock.calls.every(([spec]) => spec.excerpt !== excerptA)).toBe(true);
		expect(b.container.querySelector('[data-jobspec="updated"]')).not.toBeNull();
	});

	it('keeps a full list field focusable and describes the limit', async () => {
		const screen = await mount(JOBSPEC_FIXTURES.atLimit.job, JOBSPEC_FIXTURES.atLimit.jobSpec);
		const en = jobspecCopy('en');
		const keyword = screen.getByRole('textbox', { name: en.keywordField });
		const must = screen.getByRole('textbox', { name: en.mustHaveField });
		expect(keyword.element().hasAttribute('disabled')).toBe(false);
		expect(must.element().hasAttribute('disabled')).toBe(false);
		await keyword.click();
		await expect.element(keyword).toHaveFocus();
		await expect.element(screen.getByText(en.atLimit(JOBSPEC_KEYWORD_MAX))).toBeVisible();
		await expect.element(screen.getByText(en.atLimit(JOBSPEC_MUST_HAVE_MAX))).toBeVisible();
		expect(keyword.element().getAttribute('aria-describedby')).toContain('jobspec-keyword-error');
		expect(must.element().getAttribute('aria-describedby')).toContain('jobspec-must-error');
		expect(
			[...screen.container.querySelectorAll('p')].filter(
				(node) => node.textContent === en.keywordsHint
			)
		).toHaveLength(1);
		expect(
			[...screen.container.querySelectorAll('p')].filter(
				(node) => node.textContent === en.mustHaveHint
			)
		).toHaveLength(1);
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
		expect(empty.container.querySelector('[data-jobspec="updated"]')?.textContent?.trim()).toBe('');
		await expectAxeClean(empty.container, 'JobSpecView-414-empty');
		empty.unmount();

		const limit = await mount(JOBSPEC_FIXTURES.atLimit.job, JOBSPEC_FIXTURES.atLimit.jobSpec);
		await expect
			.element(limit.getByText(jobspecCopy('en').atLimit(JOBSPEC_KEYWORD_MAX)))
			.toBeVisible();
		await expectAxeClean(limit.container, 'JobSpecView-414-limit');
		await page.viewport(1280, 800);
	});
});
