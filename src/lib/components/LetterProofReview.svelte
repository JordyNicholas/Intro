<script lang="ts">
	import { sameLetterProofIntent, type LetterProofIntent } from '$lib/domain/letter-proof-intent';
	import type { LetterProofOption } from '$lib/fit/letter-proof-options';

	let {
		lang,
		options,
		selection,
		checking,
		onSelect
	}: {
		lang: 'en' | 'pt';
		options: LetterProofOption[];
		selection?: LetterProofIntent | null;
		checking: boolean;
		onSelect: (intent: LetterProofIntent | undefined) => void;
	} = $props();
	const copy = $derived(
		lang === 'pt'
			? {
					title: 'Evidência para a carta',
					description:
						'Opcional: escolha uma realização para citar literalmente na carta. Isso não altera a aderência nem autoriza seu uso no CV.',
					use: 'Usar na carta',
					selected: 'Selecionada para a carta',
					remove: 'Remover seleção',
					invalid:
						'A seleção não está mais disponível. Revise a evidência ou remova a seleção antes de gerar.',
					unavailable:
						'A evidência não cabe integralmente neste modelo ou não pode ser atribuída com segurança.',
					pending: 'Conferindo a evidência…',
					preview: 'Trecho que será incluído',
					mode: 'O trecho selecionado ficará intacto. A IA poderá ajustar a abertura e o encerramento.'
				}
			: {
					title: 'Cover letter evidence',
					description:
						'Optional: choose one accomplishment to quote in your letter. This does not change Fit or authorize its use in the CV.',
					use: 'Use in cover letter',
					selected: 'Selected for cover letter',
					remove: 'Remove selection',
					invalid:
						'The selection is no longer available. Review the evidence or remove the selection before generating.',
					unavailable:
						'This passage cannot fit intact in this template or cannot be safely attributed.',
					pending: 'Checking evidence…',
					preview: 'Passage to include',
					mode: 'The selected passage stays intact. AI can tailor the opening and closing.'
				}
	);
	const selected = $derived(options.find(({ intent }) => sameLetterProofIntent(intent, selection)));
</script>

{#if options.length || selection !== undefined}
	<section
		class="my-4 space-y-3 rounded-xl border border-rule bg-surface p-4"
		aria-label={copy.title}
	>
		<h3 class="font-display text-lg font-semibold">{copy.title}</h3>
		<p class="text-sm text-ink-muted">{copy.description}</p>
		{#if selection !== undefined}
			<div class="space-y-2" aria-live="polite">
				{#if checking}
					<p class="text-sm text-ink-muted">{copy.pending}</p>
				{:else if !selected?.preview}
					<p class="text-sm text-ink">{copy.invalid}</p>
				{:else}
					<p class="text-sm font-semibold">{copy.selected}</p>
					<p class="text-sm text-ink-muted">{copy.mode}</p>
					<p class="text-sm text-ink">
						<span class="font-semibold">{copy.preview}:</span>
						{selected.preview}
					</p>
				{/if}
				<button type="button" class="btn-secondary" onclick={() => onSelect(undefined)}
					>{copy.remove}</button
				>
			</div>
		{/if}
		{#each options as option (option.intent.evidenceId)}
			<div class="space-y-2 rounded-lg border border-rule p-3">
				<p class="text-xs font-semibold text-ink-muted">{option.owner} · {option.term}</p>
				<p class="text-sm text-ink">{option.text}</p>
				{#if option.preview}
					<button
						type="button"
						class="btn-secondary"
						aria-pressed={sameLetterProofIntent(option.intent, selection)}
						onclick={() => onSelect(option.intent)}
						>{sameLetterProofIntent(option.intent, selection) ? copy.selected : copy.use}</button
					>
				{:else}
					<p class="text-sm text-ink-muted">{copy.unavailable}</p>
				{/if}
			</div>
		{/each}
	</section>
{/if}
