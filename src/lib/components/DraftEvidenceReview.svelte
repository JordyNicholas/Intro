<script lang="ts">
	import { contentHasTerm } from '$lib/cv/tailor-schema';
	import type { Profile } from '$lib/domain/profile';
	import { htmlToCvLines, htmlToLetterLines } from '$lib/export/html-lines';
	import { coverMustHave } from '$lib/job/requirement-coverage';
	import { requirementStatusCopy, requirementStatusLabel } from '$lib/ui/requirement-row';

	let {
		html,
		documentKind,
		profile,
		mustHave,
		lang = 'en'
	}: {
		html: string;
		documentKind: 'cv' | 'letter';
		profile: Profile;
		mustHave: readonly string[];
		lang?: 'en' | 'pt';
	} = $props();

	let open = $state(false);
	const copy = $derived(
		lang === 'pt'
			? {
					title: 'Evidências no perfil e no rascunho',
					profile: 'Perfil',
					draft: 'Rascunho',
					mentioned: 'Mencionado',
					notFound: 'Menção não encontrada',
					note: 'Uma menção no rascunho não comprova um requisito. Confira o contexto e possíveis paráfrases.'
				}
			: {
					title: 'Profile and draft evidence',
					profile: 'Profile',
					draft: 'Draft',
					mentioned: 'Mentioned',
					notFound: 'No mention found',
					note: 'A mention in the draft does not prove a requirement is met. Check context and possible paraphrases.'
				}
	);
	const statuses = $derived(requirementStatusCopy(lang));
	const rows = $derived.by(() => {
		if (!open) return [];
		const lines = documentKind === 'cv' ? htmlToCvLines(html) : htmlToLetterLines(html);
		return coverMustHave({ mustHave }, profile).map((row) => ({
			...row,
			mentioned: lines.some(({ text }) => contentHasTerm(text, row.requirement))
		}));
	});
</script>

{#if mustHave.length}
	<details class="rounded-md border border-rule px-3" bind:open data-draft-evidence>
		<summary class="min-h-11 cursor-pointer py-3 text-sm font-medium text-ink">{copy.title}</summary
		>
		{#if open}
			<p class="text-sm text-ink-muted">{copy.note}</p>
			<ul class="mt-3 list-none divide-y divide-rule p-0">
				{#each rows as row (row.requirement)}
					<li class="space-y-1 py-2 text-sm" data-draft-requirement={row.requirement}>
						<p class="break-words font-medium text-ink">{row.requirement}</p>
						<p data-profile-evidence={row.status}>
							{copy.profile}: {requirementStatusLabel(row.status, statuses)}
						</p>
						{#if row.quote}<q class="block break-words text-ink-muted">{row.quote}</q>{/if}
						<p data-draft-mention={row.mentioned}>
							{copy.draft}: {row.mentioned ? copy.mentioned : copy.notFound}
						</p>
					</li>
				{/each}
			</ul>
		{/if}
	</details>
{/if}
