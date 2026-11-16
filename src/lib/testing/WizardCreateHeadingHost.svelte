<script lang="ts">
	import ApplicationWizard from '$lib/components/ApplicationWizard.svelte';
	import StudioLangHost from './StudioLangHost.svelte';
	import { emptyJobTarget } from '$lib/domain/application';
	import { listTemplates } from '$lib/cv/templates';
	import { listLetterTemplates } from '$lib/letter/templates';
	import { emptyProfile } from '$lib/domain/profile';

	let created = $state(false);
	const job = emptyJobTarget({
		companyName: 'Acme Cloud',
		jobTitle: 'Platform Engineer',
		rawText: 'Acme Cloud is hiring a Platform Engineer.'
	});
</script>

<StudioLangHost>
	<p data-created={created ? 'yes' : 'no'}>{created ? 'created' : 'idle'}</p>
	<ApplicationWizard
		step="details"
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
		create={() => {
			created = true;
		}}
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
