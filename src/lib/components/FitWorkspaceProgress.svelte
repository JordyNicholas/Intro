<script lang="ts">
	import type { ApplicationLang } from '$lib/domain/application';

	let {
		lang,
		current,
		fitOnly,
		savedProfile,
		hasTemplate,
		hasPosting,
		mapReady,
		fitReviewed = false,
		hasDraft
	}: {
		lang: ApplicationLang;
		current: 'fit' | 'context' | 'draft';
		fitOnly: boolean;
		savedProfile: boolean;
		hasTemplate: boolean;
		hasPosting: boolean;
		mapReady: boolean;
		fitReviewed?: boolean;
		hasDraft: boolean;
	} = $props();

	const copy = $derived(
		lang === 'pt'
			? {
					workflow: 'Fluxo da candidatura',
					step: 'Etapa',
					of: 'de',
					all: 'Ver etapas',
					setup: 'Configuração',
					profile: 'Perfil',
					template: 'Modelo',
					context: 'Vaga',
					fit: 'Aderência',
					draft: 'Rascunho',
					export: 'Exportação',
					saved: 'Salvo',
					selected: 'Selecionado',
					notYet: 'Pendente',
					mapReady: 'Mapa pronto',
					reviewed: 'Revisado',
					available: 'Disponível',
					notTracked: 'Não registrada'
				}
			: {
					workflow: 'Application workflow',
					step: 'Step',
					of: 'of',
					all: 'View stages',
					setup: 'Setup',
					profile: 'Profile',
					template: 'Template',
					context: 'Job',
					fit: 'Fit',
					draft: 'Draft',
					export: 'Export',
					saved: 'Saved',
					selected: 'Selected',
					notYet: 'Pending',
					mapReady: 'Map ready',
					reviewed: 'Reviewed',
					available: 'Available',
					notTracked: 'Not tracked'
				}
	);

	type Stage = {
		key: 'setup' | 'profile' | 'template' | 'context' | 'fit' | 'draft' | 'export';
		status: string;
	};
	const stages = $derived.by((): Stage[] => {
		const pre: Stage[] = [
			{ key: 'setup', status: copy.available },
			{ key: 'profile', status: savedProfile ? copy.saved : copy.notYet }
		];
		if (!fitOnly) pre.push({ key: 'template', status: hasTemplate ? copy.selected : copy.notYet });
		pre.push(
			{ key: 'context', status: hasPosting ? copy.saved : copy.notYet },
			{ key: 'fit', status: fitReviewed ? copy.reviewed : mapReady ? copy.mapReady : copy.notYet }
		);
		if (!fitOnly)
			pre.push(
				{ key: 'draft', status: hasDraft ? copy.available : copy.notYet },
				{ key: 'export', status: copy.notTracked }
			);
		return pre;
	});
	const ordinal = $derived(stages.findIndex((stage) => stage.key === current) + 1);
</script>

{#snippet stageList()}
	<ol>
		{#each stages as stage, index (stage.key)}
			<li aria-current={stage.key === current ? 'step' : undefined}>
				<span class="workflow-index" aria-hidden="true">{index + 1}</span>
				<span><strong>{copy[stage.key]}</strong><small>{stage.status}</small></span>
			</li>
		{/each}
	</ol>
{/snippet}

<nav class="fit-workflow" aria-label={copy.workflow}>
	<p class="workflow-desktop">{copy.step} {ordinal} {copy.of} {stages.length} · {copy[current]}</p>
	<div class="workflow-desktop">{@render stageList()}</div>
	<details class="workflow-narrow">
		<summary
			>{copy.step}
			{ordinal}
			{copy.of}
			{stages.length} · {copy[current]} <span>{copy.all}</span></summary
		>
		{@render stageList()}
	</details>
</nav>

<style>
	.fit-workflow {
		margin-top: 0.8rem;
		min-width: 0;
	}
	.fit-workflow p,
	summary {
		color: var(--intro-studio-muted);
		font-size: 0.84rem;
		margin: 0 0 0.3rem;
	}
	ol {
		display: flex;
		flex-wrap: wrap;
		gap: 0.38rem;
		list-style: none;
		margin: 0;
		padding: 0;
	}
	li {
		display: flex;
		gap: 0.33rem;
		align-items: center;
		padding: 0.28rem 0.5rem;
		border-radius: var(--md-sys-shape-corner-small);
	}
	li[aria-current='step'] {
		background: var(--intro-studio-selection);
		color: var(--intro-studio-action);
	}
	.workflow-index {
		color: var(--intro-studio-muted);
		font-size: 0.78rem;
	}
	li strong {
		display: block;
		font-size: 0.79rem;
		overflow-wrap: anywhere;
	}
	li small {
		display: block;
		font-size: 0.68rem;
		color: var(--intro-studio-muted);
	}
	.workflow-narrow {
		display: none;
	}
	summary {
		cursor: pointer;
		min-height: 44px;
		padding: 0.5rem 0;
	}
	summary span {
		color: var(--intro-studio-action);
		margin-inline-start: 0.35rem;
		text-decoration: underline;
	}
	summary:focus-visible {
		outline: 2px solid var(--intro-studio-action);
		outline-offset: 2px;
	}
	@media (max-width: 720px) {
		.workflow-desktop {
			display: none;
		}
		.workflow-narrow {
			display: block;
		}
	}
</style>
