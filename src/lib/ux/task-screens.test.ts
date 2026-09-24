import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(import.meta.dirname, '../../..');

function read(path: string): string {
	return readFileSync(resolve(root, path), 'utf8');
}

function between(source: string, start: string, end: string): string {
	const from = source.indexOf(start);
	const to = source.indexOf(end, from + start.length);
	expect(from).toBeGreaterThanOrEqual(0);
	expect(to).toBeGreaterThan(from);
	return source.slice(from, to);
}

describe('new application task', () => {
	const page = read('src/routes/app/applications/new/+page.svelte');

	it('keeps one step and puts the failure on the button that failed', () => {
		expect(page).not.toContain('next screen');
		expect(page).not.toContain('reviewable');
		expect(page).toContain('Create opens that review');
		expect(page).toContain('goto(resolve(`/app/applications/${app.id}#facts`))');

		for (const [start, end, action] of [
			["step === 'job'", "step === 'company'", 'onclick={ingestJob}'],
			["step === 'company'", 'Create opens that review', 'onclick={researchCompany}']
		] as const) {
			const step = between(page, start, end);
			expect(step.indexOf('wizard-action-error')).toBeGreaterThan(step.indexOf(action));
			expect(step).toContain('aria-busy={busy}');
			expect(step.match(/<BusyBar/g)).toHaveLength(1);
		}

		const outputs = page.slice(page.indexOf('Create opens that review'));
		expect(outputs.match(/btn-primary/g)).toHaveLength(1);
		expect(outputs).not.toContain('<BusyBar');
	});
});

describe('other screens, one filled action', () => {
	it('keeps AI setup as one step, a list of kinds, and the failure on the test button', () => {
		const page = read('src/routes/setup/ai/+page.svelte');
		expect(page).not.toContain('motion-rise');
		const kind = between(page, "step === 'kind'", "step === 'provider'");
		expect(kind).toContain('role="list"');
		expect(kind).not.toContain('grid');
		expect(kind).not.toContain('btn-primary');

		const test = between(page, "step === 'test'", "step === 'confirm'");
		expect(test).toContain('aria-busy={testing}');
		expect(test.match(/<BusyBar/g)).toHaveLength(1);
		expect(test).toContain('Testing…');
		expect(test).toContain('Cancel');
		expect(test.indexOf('ai-test-error')).toBeGreaterThan(test.indexOf('onclick={runTest}'));
		expect(test).toContain("testResult?.ok ? 'btn-secondary' : 'btn-primary'");
		expect(test).toContain("testResult?.ok ? 'btn-primary' : 'btn-secondary'");
	});

	it('keeps studio home to one filled action and a hairline recent list', () => {
		const page = read('src/routes/app/+page.svelte');
		const actions = between(page, 'flex flex-wrap gap-3 pt-1', 'Recent');
		const [withProfile, withoutProfile] = actions.split('{:else}');
		expect(withProfile.match(/btn-primary/g)).toHaveLength(1);
		expect(withoutProfile.match(/btn-primary/g)).toHaveLength(1);
		expect(page).toContain('No applications yet');
		expect(page).toContain('divide-y divide-rule/70');
		expect(page).not.toContain('rounded');
	});

	it('keeps profile import and review, with one filled submit in each column', () => {
		const page = read('src/routes/app/profile/+page.svelte');
		expect(page).toContain('type="checkbox"');
		expect(page).toContain('aria-label="Profile panels"');
		expect(page).toContain("panel === 'import'");
		expect(page).toContain("panel === 'review'");
		const cv = between(page, 'import-cv-heading', 'import-li-heading');
		expect(cv).toContain('file-btn');
		expect(cv).toContain('class="btn-outline self-start"');
		expect(cv).not.toContain('btn-primary');
		expect(cv).toContain('aria-busy={cvBusy}');
		expect(cv).toContain('Reading file…');
		expect(cv).toContain('Structuring…');
		const linkedin = between(page, 'import-li-heading', 'Load John Doe sample');
		expect(linkedin.match(/btn-primary/g)).toHaveLength(1);
		expect(linkedin).toContain('Add from URL');
		expect(linkedin).toContain('class="file-btn file-btn-outline"');
		expect(linkedin).toContain('Choose LinkedIn PDF');
		expect(linkedin).toContain('class="btn-outline self-start"');
		expect(linkedin).toContain('aria-busy={liBusy}');
		expect(linkedin).toContain('Fetching…');
		expect(page).toContain('class="btn-secondary no-underline"');
		expect(page).not.toContain('Import in progress');
		expect(page).not.toContain('skeleton');
	});

	it('keeps template samples on a sheet and saves as the filled action', () => {
		const page = read('src/routes/app/templates/+page.svelte');
		expect(page).toContain('<ul class="space-y-10">');
		expect(page).not.toContain('grid-cols');
		expect(page).toContain('Save blank order');
		expect(page).toContain('Save uploaded model');
		const preview = read('src/lib/components/cv/TemplatePreview.svelte');
		expect(preview).toContain('paper-sheet');
		expect(preview).not.toContain('btn-primary');
		expect(read('src/lib/components/cv/SampleCvDialog.svelte')).toContain('paper-sheet');
	});
});

describe('wait on the section that is waiting', () => {
	const desk = read('src/routes/app/applications/[id]/+page.svelte');

	it('replaces the empty draft with one indicator and does not spin each claim', () => {
		const facts = between(desk, 'id="facts"', 'desk-panes__primary');
		expect(facts).not.toContain('BusyBar');
		expect(facts).not.toContain('skeleton');

		const cvWait = between(desk, '{:else if busyCv}', 'The CV draft will appear here');
		expect(cvWait.match(/<BusyBar/g)).toHaveLength(1);
		expect(cvWait).toContain('Generating…');
		expect(cvWait).not.toContain('<button');

		const letterWait = between(desk, '{:else if busy}', 'The letter draft will appear here');
		expect(letterWait.match(/<BusyBar/g)).toHaveLength(1);
		expect(letterWait).toContain('Generating…');
		expect(letterWait).not.toContain('<button');

		expect(desk).toContain('onclick={cancelCv}');
		expect(desk).toContain('onclick={cancelLetter}');
		expect(desk).toContain('aria-busy={busyCv}');
		expect(desk).toContain('aria-busy={busy}');
		expect(desk).not.toContain('paper-sheet');
		expect(desk).toContain('The CV draft will appear here');
		expect(desk).toContain('The letter draft will appear here');
	});
});
