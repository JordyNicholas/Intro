<script lang="ts">
	import ApplicationWizard from '$lib/components/ApplicationWizard.svelte';
	import StudioLangHost from './StudioLangHost.svelte';
	import { emptyJobTarget, type ApplicationOutput } from '$lib/domain/application';
	import { listTemplates } from '$lib/cv/templates';
	import { listLetterTemplates } from '$lib/letter/templates';
	import { emptyProfile } from '$lib/domain/profile';
	import type { WizardStepId } from '$lib/ux/wizard-validate';

	let step = $state<WizardStepId>('details');
	let outputs = $state<ApplicationOutput[]>(['cv', 'letter']);
	let fit = $state(true);
	let created = $state<{ outputs: ApplicationOutput[]; fit: boolean } | null>(null);

	const job = emptyJobTarget({
		companyName: 'Acme Cloud',
		jobTitle: 'Platform Engineer',
		rawText: 'Acme Cloud is hiring a Platform Engineer.'
	});

	function create() {
		created = { outputs: [...outputs], fit };
	}
</script>

<StudioLangHost>
	<p data-created={created ? JSON.stringify(created) : ''}>{created ? 'created' : 'idle'}</p>
	<ApplicationWizard
		bind:step
		jobUrl="https://example.com/jobs/platform"
		jobPaste=""
		manualTitle="Platform Engineer"
		companyWebsite=""
		companyNotes=""
		{job}
		facts={[]}
		bind:outputs
		bind:fit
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
		{create}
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
