<script lang="ts">
	import { fade } from 'svelte/transition';
	import type { CvTemplate } from '$lib/domain/template';
	import { buildCvHtml } from '$lib/cv/build';
	import { johnDoeSampleProfile } from '$lib/cv/sample-profile';
	import { dialogFade } from '$lib/ux/motion';

	type Props = {
		template: CvTemplate;
		open: boolean;
		onClose: () => void;
	};

	let { template, open, onClose }: Props = $props();

	const html = $derived(
		buildCvHtml({
			profile: johnDoeSampleProfile(),
			template: {
				...template,
				sections: template.sections.length
					? template.sections
					: ['summary', 'experience', 'education', 'skills']
			}
		})
	);

	function onKey(e: KeyboardEvent) {
		if (e.key === 'Escape') onClose();
	}
</script>

{#if open}
	<div
		class="sample-cv-dialog"
		transition:fade={dialogFade()}
		role="dialog"
		aria-modal="true"
		aria-label={`Sample CV — ${template.name}`}
		tabindex="-1"
		onkeydown={onKey}
	>
		<button type="button" class="sample-cv-dialog__backdrop" aria-label="Close" onclick={onClose}
		></button>
		<div class="sample-cv-dialog__panel">
			<div class="flex flex-wrap items-start justify-between gap-3 border-b border-rule/70 pb-3">
				<div class="space-y-1">
					<p class="text-xs font-semibold uppercase tracking-[0.14em] text-accent">Sample</p>
					<h2 class="font-display text-2xl font-semibold tracking-tight">{template.name}</h2>
					<p class="text-sm text-ink-muted">
						John Doe fixture — structure only. Your profile facts fill the real CV.
					</p>
				</div>
				<button type="button" class="btn-outline" onclick={onClose}>Close</button>
			</div>
			<div class="sample-cv-dialog__paper paper-sheet">
				<!-- eslint-disable-next-line svelte/no-at-html-tags -->
				{@html html}
			</div>
		</div>
	</div>
{/if}

<style>
	.sample-cv-dialog {
		position: fixed;
		inset: 0;
		z-index: 50;
		display: flex;
		align-items: flex-start;
		justify-content: center;
		padding: 1.5rem 1rem 2rem;
		overflow: auto;
	}

	.sample-cv-dialog__backdrop {
		position: fixed;
		inset: 0;
		border: 0;
		background: var(--backdrop);
		background: color-mix(in srgb, var(--ink) 45%, transparent);
		cursor: pointer;
	}

	.sample-cv-dialog__panel {
		position: relative;
		z-index: 1;
		width: min(40rem, 100%);
		margin-top: 1rem;
		border: 1px solid var(--rule);
		background: var(--surface);
		padding: 1.25rem 1.25rem 1.5rem;
		box-shadow: 0 12px 40px #1a23302e;
		box-shadow: 0 12px 40px color-mix(in srgb, var(--ink) 18%, transparent);
	}

	.sample-cv-dialog__paper {
		margin-top: 1rem;
		padding: 1.25rem 1.1rem;
		border: 1px solid var(--rule);
	}
</style>
