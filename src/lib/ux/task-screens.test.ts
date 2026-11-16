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
	const wizard = read('src/lib/components/ApplicationWizard.svelte');

	it('keeps one step and puts the failure on the button that failed', () => {
		expect(wizard).not.toContain('next screen');
		expect(wizard).not.toContain('reviewable');
		expect(wizard).toContain('t.proposed');
		expect(read('src/lib/ux/studio-copy.ts')).toContain('Create opens that review');
		expect(page).toContain('goto(resolve(`/app/applications/${app.id}#facts`))');
		expect(page).toContain('fit,');
		expect(page).not.toContain('window.confirm');
		expect(page).not.toContain('confirmInterrupt(');
		expect(wizard).toContain('<Dialog');
		expect(page).toContain('restoring={!hydrated}');
		expect(page).toContain('await tick()');
		expect(wizard).toContain('shouldFocusWizardStepHeading');
		expect(wizard).toContain('createRestoreLatch');

		const job = between(wizard, "currentId === 'job'", "currentId === 'outputs'");
		expect(job.indexOf('wizard-action-error')).toBeGreaterThan(job.indexOf('onclick={goNextJob}'));
		expect(job).toContain('aria-busy={busy}');
		expect(job.match(/<BusyBar/g)).toHaveLength(1);

		const outputs = between(wizard, "currentId === 'outputs'", '{:else}');
		expect(outputs.match(/btn-primary/g)).toHaveLength(1);
		expect(outputs).not.toContain('<BusyBar');
		expect(outputs).toContain("aria-disabled={noneSelected ? 'true' : undefined}");
		expect(outputs).toContain('onclick={goNextOutputs}');
		expect(outputs).not.toContain('outputs.length === 0');
		expect(wizard).not.toContain('outputs.length === 0');
		expect(page).toContain('wizardCreateErrorMessage');
		expect(page).toContain('wizardIngestErrorMessage');
		expect(page).toContain('wizardResearchErrorMessage');
		expect(page).not.toContain('err instanceof Error ? err.message');
		expect(page).not.toContain('data.message ??');
		expect(page).not.toContain("'Job ingest failed.'");
		expect(page).not.toContain("'Company research failed.'");
		expect(page).not.toContain("'Could not reach job ingest.'");
		expect(page).not.toContain("'Could not reach company research.'");

		const details = wizard.slice(wizard.indexOf("currentId === 'outputs'"));
		const detailsPane = details.slice(details.indexOf('{:else}'));
		expect(detailsPane).toContain('onclick={researchCompany}');
		expect(detailsPane).toContain('t.proposed');
		expect(detailsPane.match(/variant="filled"/g)).toHaveLength(1);
		expect(detailsPane).toContain('<BusyBar');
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
		expect(test).toContain('s.testing');
		expect(test).toContain('copy.cancel');
		expect(read('src/lib/ux/studio-copy.ts')).toContain('Testing…');
		expect(test.indexOf('ai-test-error')).toBeGreaterThan(test.indexOf('onclick={runTest}'));
		expect(test).toContain('<ErrorCard');
		expect(test).toContain('onRetry={runTest}');
		expect(test).not.toContain('role="dialog"');
		expect(test).toContain("testResult?.ok ? 'btn-secondary' : 'btn-primary'");
		expect(test).toContain("testResult?.ok ? 'btn-primary' : 'btn-secondary'");
	});

	it('keeps studio home to one filled action and a hairline recent list', () => {
		const page = read('src/routes/app/+page.svelte');
		const actions = between(page, 'flex flex-wrap gap-3 pt-1', 't.recent');
		const [withProfile, withoutProfile] = actions.split('{:else}');
		expect(withProfile.match(/btn-primary/g)).toHaveLength(1);
		expect(withoutProfile.match(/btn-primary/g)).toHaveLength(1);
		expect(page).toContain('t.empty');
		expect(read('src/lib/ux/studio-copy.ts')).toContain('No applications yet');
		expect(page).toContain('divide-y divide-rule/70');
		expect(page).toContain('joinApplicationMeta');
		expect(page).not.toContain('rounded');
	});

	it('keeps profile import and review, with one filled submit in each column', () => {
		const page = read('src/routes/app/profile/+page.svelte');
		expect(page).toContain('type="checkbox"');
		expect(page).toContain('aria-label={t.panelsAria}');
		expect(page).toContain("panel === 'import'");
		expect(page).toContain("panel === 'review'");
		const cv = between(page, 'import-cv-heading', 'import-li-heading');
		expect(cv).toContain('file-btn');
		expect(cv).toContain('class="btn-outline self-start"');
		expect(cv).not.toContain('btn-primary');
		expect(cv).toContain('aria-busy={cvBusy}');
		expect(cv).toContain('t.readingFile');
		expect(cv).toContain('t.structuring');
		const linkedin = between(page, 'import-li-heading', 't.loadSample');
		expect(linkedin.match(/btn-primary/g)).toHaveLength(1);
		expect(linkedin).toContain('t.addFromUrl');
		expect(linkedin).toContain('class="file-btn file-btn-outline"');
		expect(linkedin).toContain('t.chooseLi');
		expect(linkedin).toContain('class="btn-outline self-start"');
		expect(linkedin).toContain('aria-busy={liBusy}');
		expect(linkedin).toContain('t.fetching');
		expect(read('src/lib/ux/studio-copy.ts')).toContain('Add from URL');
		expect(read('src/lib/ux/studio-copy.ts')).toContain('Choose LinkedIn PDF');
		expect(page).toContain('class="btn-secondary no-underline"');
		expect(page).not.toContain('Import in progress');
		expect(page).not.toContain('skeleton');
	});

	it('keeps template samples on a sheet and saves as the filled action', () => {
		const page = read('src/routes/app/templates/+page.svelte');
		expect(page).toContain('<ul class="space-y-10">');
		expect(page).not.toContain('grid-cols');
		expect(page).toContain('t.saveBlank');
		expect(page).toContain('t.saveUploaded');
		expect(read('src/lib/ux/studio-copy.ts')).toContain('Save blank order');
		expect(read('src/lib/ux/studio-copy.ts')).toContain('Save uploaded model');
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

		const cvWait = between(desk, '{:else if busyCv}', 'd.cvEmptyTitle');
		expect(cvWait.match(/<BusyBar/g)).toHaveLength(1);
		expect(cvWait).toContain('label={d.generatingCv}');
		expect(cvWait).toContain('d.generating');
		expect(cvWait).not.toContain('<button');

		const letterWait = between(desk, '{:else if busy}', 'd.letterEmptyTitle');
		expect(letterWait.match(/<BusyBar/g)).toHaveLength(1);
		expect(letterWait).toContain('label={d.generatingLetter}');
		expect(letterWait).toContain('d.generating');
		expect(letterWait).not.toContain('<button');

		expect(desk).toContain('onCancelCv={cancelCv}');
		expect(desk).toContain('onCancelLetter={cancelLetter}');
		expect(desk).toContain('aria-busy={busyCv}');
		expect(desk).toContain('aria-busy={busy}');
		expect(desk).not.toContain('paper-sheet');
		expect(desk).toContain('d.cvEmptyTitle');
		expect(desk).toContain('d.letterEmptyTitle');
		expect(read('src/lib/ux/studio-copy.ts')).toContain('The CV draft will appear here');
		expect(read('src/lib/ux/studio-copy.ts')).toContain('The letter draft will appear here');
		expect(desk).toContain('ariaLabel={d.cvDraft}');
		expect(desk).toContain('ariaLabel={d.letterDraft}');
		expect(desk).not.toContain('Generating the CV…');
		expect(desk).not.toContain('Generating the letter…');
	});
});
