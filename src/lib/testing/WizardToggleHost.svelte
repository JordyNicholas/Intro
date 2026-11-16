<script lang="ts">
	import ApplicationWizard from '$lib/components/ApplicationWizard.svelte';
	import StudioLangHost from './StudioLangHost.svelte';
	import { emptyJobTarget, type ApplicationOutput } from '$lib/domain/application';
	import { listTemplates } from '$lib/cv/templates';
	import { listLetterTemplates } from '$lib/letter/templates';
	import { emptyProfile } from '$lib/domain/profile';
	import type { WizardStepId } from '$lib/ux/wizard-validate';

	let step = $state<WizardStepId>('details');
	let outputs = $state<ApplicationOutput[]>(['letter']);
	let fit = $state(false);
	let manualTitle = $state('Platform Engineer');
	let letterTemplateId = $state('harvard-mcs');
	let companyNotes = $state('Knew the team from a meetup.');

	const job = emptyJobTarget({
		companyName: 'Acme Cloud',
		jobTitle: 'Platform Engineer',
		rawText: 'Acme Cloud is hiring a Platform Engineer.'
	});

	function toggleOutput(o: ApplicationOutput) {
		outputs = outputs.includes(o) ? outputs.filter((x) => x !== o) : [...outputs, o];
	}

	function toggleFit() {
		fit = !fit;
	}
</script>

<StudioLangHost>
	<ApplicationWizard
		bind:step
		jobUrl="https://example.com/jobs/platform"
		jobPaste="Acme Cloud is hiring a Platform Engineer to own the control plane."
		bind:manualTitle
		companyWebsite=""
		bind:companyNotes
		{job}
		facts={[]}
		bind:outputs
		bind:fit
		templates={listTemplates()}
		letterTemplates={listLetterTemplates()}
		templateId="harvard-college"
		{letterTemplateId}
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
		{toggleOutput}
		{toggleFit}
		selectTemplate={() => undefined}
		selectLetterTemplate={(id) => {
			letterTemplateId = id;
		}}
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
