<script lang="ts">
	import RequirementStatusRow from '$lib/components/RequirementStatusRow.svelte';
	import type {
		RequirementAction,
		RequirementCitationInput,
		RequirementLang,
		RequirementStatus
	} from '$lib/ui/requirement-row';

	let {
		requirement,
		status,
		citation = null,
		action = null,
		lang = 'en'
	}: {
		requirement: string;
		status: RequirementStatus;
		citation?: RequirementCitationInput;
		action?: RequirementAction | null;
		lang?: RequirementLang;
	} = $props();
</script>

<ul>
	<RequirementStatusRow {requirement} {status} {citation} {action} {lang} />
</ul>
