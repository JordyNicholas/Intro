<script lang="ts">
	import type { ApplicationLang } from '$lib/domain/application';
	import type { CvSectionId, CvTemplate } from '$lib/domain/template';
	import { studioCopy } from '$lib/ux/studio-copy';

	type Props = {
		template: CvTemplate;
		/** Compact chip preview vs larger browse card */
		size?: 'sm' | 'md';
		lang?: ApplicationLang;
		/** When set, the miniature is a button that opens the sample */
		onOpenSample?: () => void;
	};

	let { template, size = 'sm', lang = 'en', onOpenSample }: Props = $props();

	const copy = $derived(studioCopy(lang));
	const sectionLabels = $derived(copy.templates.previewSections);

	const order = $derived(
		template.sections.length ? template.sections : (['summary', 'experience', 'education'] as const)
	);

	const densityClass = $derived(
		template.density === 'compact' ? 'gap-1' : template.density === 'air' ? 'gap-2.5' : 'gap-1.5'
	);
</script>

{#snippet preview()}
	<div class="template-preview__page {densityClass}" aria-hidden="true">
		<div class="template-preview__name"></div>
		<div class="template-preview__meta"></div>
		{#each order as sid (sid)}
			<div class="template-preview__section" data-style={template.headingStyle}>
				<span class="template-preview__heading">{sectionLabels[sid as CvSectionId] ?? sid}</span>
				<span class="template-preview__lines">
					<span></span>
					<span></span>
					{#if template.density !== 'compact'}
						<span></span>
					{/if}
				</span>
			</div>
		{/each}
		{#if !template.sections.length}
			<p class="template-preview__empty">{copy.templates.blank}</p>
		{/if}
	</div>
{/snippet}

<div
	class="template-preview paper-sheet template-preview--{size}"
	class:template-preview--interactive={onOpenSample}
	data-heading={template.headingStyle}
>
	{@render preview()}
	{#if onOpenSample}
		<!-- The illustration is not a text label. Keep the button separate in the DOM. -->
		<button
			type="button"
			class="template-preview__trigger"
			aria-label={copy.templates.previewAria(template.name)}
			onclick={onOpenSample}
		></button>
	{/if}
</div>

<style>
	.template-preview {
		overflow: hidden;
		border: 1px solid var(--rule);
		background: var(--surface);
		box-shadow: 0 1px 0 #1a23300f;
		box-shadow: 0 1px 0 color-mix(in srgb, var(--ink) 6%, transparent);
		padding: 0;
		text-align: left;
		color: inherit;
		font: inherit;
	}

	.template-preview--interactive {
		position: relative;
		display: inline-block;
	}

	.template-preview__trigger {
		position: absolute;
		inset: 0;
		border: 0;
		padding: 0;
		background: transparent;
		cursor: pointer;
	}

	.template-preview__trigger:focus-visible {
		outline-offset: -3px;
	}

	.template-preview--interactive:hover {
		border-color: var(--accent);
		box-shadow: 0 0 0 1px #1e4d6b59;
		box-shadow: 0 0 0 1px color-mix(in srgb, var(--accent) 35%, transparent);
	}

	.template-preview--sm {
		width: 7.5rem;
		height: 9.5rem;
	}

	.template-preview--md {
		width: 11rem;
		height: 14rem;
	}

	.template-preview__page {
		display: flex;
		flex-direction: column;
		height: 100%;
		padding: 0.55rem 0.5rem;
		background: linear-gradient(180deg, #faf8f2, var(--surface));
		background: linear-gradient(
			180deg,
			color-mix(in srgb, var(--surface) 92%, white),
			var(--surface)
		);
		pointer-events: none;
	}

	.template-preview__name {
		height: 0.35rem;
		width: 55%;
		background: var(--ink);
		opacity: 0.75;
	}

	.template-preview__meta {
		margin-top: 0.25rem;
		height: 0.2rem;
		width: 70%;
		background: var(--ink-muted);
		opacity: 0.35;
	}

	.template-preview__section {
		display: flex;
		flex-direction: column;
		gap: 0.2rem;
		min-height: 0;
	}

	.template-preview__heading {
		font-size: 0.45rem;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		color: var(--ink);
		line-height: 1.2;
	}

	.template-preview__section[data-style='ruled'] .template-preview__heading {
		border-bottom: 1px solid var(--rule);
		padding-bottom: 0.1rem;
	}

	.template-preview__section[data-style='accent'] .template-preview__heading {
		color: var(--accent);
	}

	.template-preview__lines {
		display: flex;
		flex-direction: column;
		gap: 0.12rem;
	}

	.template-preview__lines span {
		display: block;
		height: 0.15rem;
		background: var(--rule);
	}

	.template-preview__lines span:nth-child(1) {
		width: 100%;
	}
	.template-preview__lines span:nth-child(2) {
		width: 88%;
	}
	.template-preview__lines span:nth-child(3) {
		width: 72%;
	}

	.template-preview__empty {
		margin: auto 0 0;
		font-size: 0.55rem;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--ink-muted);
	}

	.template-preview--md .template-preview__heading {
		font-size: 0.58rem;
	}

	.template-preview--md .template-preview__name {
		height: 0.45rem;
	}
</style>
