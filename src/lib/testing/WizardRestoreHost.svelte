<script lang="ts">
	import ApplicationWizard from '$lib/components/ApplicationWizard.svelte';
	import StudioLangHost from './StudioLangHost.svelte';
	import { emptyJobTarget } from '$lib/domain/application';
	import { listTemplates } from '$lib/cv/templates';
	import { listLetterTemplates } from '$lib/letter/templates';
	import { emptyProfile } from '$lib/domain/profile';
	import type { WizardStepId } from '$lib/ux/wizard-validate';

	let restoring = $state(true);
	let step = $state<WizardStepId>('job');
	const job = emptyJobTarget({
		companyName: 'Acme Cloud',
		jobTitle: 'Platform Engineer',
		rawText: 'Acme Cloud is hiring a Platform Engineer.'
	});

	/** Same flush as the page: applyDraft and hydrated=true in one handler. */
	function restoreDraft() {
		(document.activeElement as HTMLElement | null)?.blur();
		step = 'details';
		restoring = false;
	}
</script>

<StudioLangHost>
	<button type="button" onclick={restoreDraft}>Restore draft</button>
	<ApplicationWizard
		{restoring}
		bind:step
		jobUrl="https://example.com/jobs/platform"
		jobPaste=""
		manualTitle="Platform Engineer"
		companyWebsite=""
		companyNotes=""
		{job}
		facts={[]}
		outputs={['letter']}
		fit={false}
		templates={listTemplates()}
		letterTemplates={listLetterTemplates()}
		templateId="harvard-college"
		letterTemplateId="harvard-mcs"
		lang="en"
		assist={false}
		canAssist={false}
		busy={false}
		stepSlow={false}
		error={null}
		warning={null}
		ingestJob={() => undefined}
		researchCompany={() => undefined}
		create={() => undefined}
		cancelStep={() => undefined}
		leave={() => undefined}
		toggleOutput={() => undefined}
		toggleFit={() => undefined}
		selectTemplate={() => undefined}
		selectLetterTemplate={() => undefined}
		setLang={() => undefined}
		profile={emptyProfile({
			id: 'profile-acme',
			skills: ['TypeScript'],
			experience: [
				{
					id: 'exp-1',
					company: 'Acme Cloud',
					title: 'Platform Engineer',
					bullets: ['Shipped billing APIs.']
				}
			]
		})}
	/>
</StudioLangHost>
