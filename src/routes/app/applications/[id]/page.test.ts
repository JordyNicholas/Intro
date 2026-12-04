import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createApplication, type Application } from '$lib/domain/application';
import { JOBSPEC_FIXTURES } from '$lib/ui/jobspec-view.fixtures';
import { saveJobSpecForId } from '$lib/ui/jobspec-view';
import { studioCopy } from '$lib/ux/studio-copy';

const desk = readFileSync(resolve(import.meta.dirname, './+page.svelte'), 'utf8');

describe('application desk JobSpec save', () => {
	it('wires page.params.id into load and JobSpec save', () => {
		expect(desk).toContain('const id = page.params.id');
		expect(desk).toContain('{#key app.id}');
		expect(desk).toContain('applicationId={app.id}');
		expect(desk).toContain('function saveJobSpecFor');
		expect(desk).toContain('onSave={(spec, id) => saveJobSpecFor(id, spec)}');
		expect(desk).toContain('FitMapView');
		expect(desk).toContain('markFitCompleted');
		expect(desk).toContain('completeFitReview');
		expect(desk).toContain('{#if canDraft}');
		const fitMapView = readFileSync(
			resolve(import.meta.dirname, '../../../../lib/components/FitMapView.svelte'),
			'utf8'
		);
		expect(fitMapView).toContain('RequirementStatusRow');
		expect(fitMapView).toContain('requirement={item.term}');
		expect(fitMapView).toContain('citation={item.evidence.map');
		expect(fitMapView).toContain("action={item.status === 'not_found'");
	});

	it('keeps a pending excerpt on the original application when page.params.id changes', () => {
		const excerptA = 'Typed in A before page.params.id changed.';
		const specB = JOBSPEC_FIXTURES.derived.jobSpec;
		const appA = createApplication({
			job: JOBSPEC_FIXTURES.edited.job,
			outputs: ['letter'],
			jobSpec: JOBSPEC_FIXTURES.edited.jobSpec
		});
		const appB = createApplication({
			job: JOBSPEC_FIXTURES.derived.job,
			outputs: ['cv'],
			jobSpec: specB
		});
		const apps = new Map<string, Application>([
			[appA.id, appA],
			[appB.id, appB]
		]);
		const page = { params: { id: appA.id } };
		const load = (id: string) => apps.get(id) ?? null;
		const save = (app: Application) => {
			apps.set(app.id, app);
		};

		function loadDeskFromParams(): Application | null {
			const id = page.params.id;
			return id ? load(id) : null;
		}

		let current = loadDeskFromParams();
		expect(current?.id).toBe(appA.id);

		const pendingFromA = {
			...JOBSPEC_FIXTURES.edited.jobSpec,
			excerpt: excerptA,
			edited: true
		};

		page.params.id = appB.id;
		current = loadDeskFromParams();
		expect(current?.id).toBe(appB.id);

		saveJobSpecForId(appA.id, pendingFromA, current, load, save);

		expect(apps.get(appA.id)?.jobSpec?.excerpt).toBe(excerptA);
		expect(apps.get(appB.id)?.jobSpec).toEqual(specB);
		expect(current?.id).toBe(appB.id);
		expect(current?.jobSpec).toEqual(specB);
	});

	it('does not assume outputs is non-empty in the subtitle', () => {
		expect(desk).toContain('joinApplicationMeta([');
		expect(desk).toContain(
			"app.outputs.map((item) => (item === 'letter' ? d.coverLetter : d.cv)).join(' · '),"
		);
	});

	it('reads user-visible desk labels from the EN/PT studio dictionaries', () => {
		const en = studioCopy('en').desk;
		const pt = studioCopy('pt').desk;
		expect(pt.jobTitle).toBe('Título da vaga');
		expect(pt.print).toBe('Imprimir');
		expect(pt.jobTitle).not.toBe(en.jobTitle);
		expect(pt.print).not.toBe(en.print);
		expect(pt.factsLead).not.toBe(en.factsLead);
		expect(pt.editReady).toContain('Imprimir');
		expect(desk).toContain('{d.jobTitle}');
		expect(desk).toContain('{d.print}');
		expect(desk).toContain('{d.factsLead}');
		expect(desk).toContain('{d.jobTitleHint}');
		expect(desk).toContain('{d.editReady}');
		expect(desk).toContain('{d.refine}');
		expect(desk).toContain('{ui.issue}');
		expect(desk).toContain('d.notFound');
		expect(desk).toContain('d.rewriteLlm');
		expect(desk).toContain('studioLang.current');
		expect(desk).toContain('sourceTypeLabel(fact.sourceType, studioLang.current)');
		expect(desk).toContain('data-fact-source={fact.sourceType}');
		expect(desk).not.toContain("fact.sourceType.replace(/_/g, ' ')");
		expect(desk).not.toContain('>Job title<');
		expect(desk).not.toContain('>Print</button');
		expect(desk).not.toContain('Refine and download');
		expect(desk).not.toContain('Loading editor…');
		expect(desk).not.toContain('Company briefing');
		expect(desk).not.toContain('Application not found.');
		expect(desk).not.toContain('Selection rewritten with grounded AI assist');
	});
});
