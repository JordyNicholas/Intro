<script lang="ts">
	import { layoutCvHtml, layoutLetterHtml, type PaperPaint } from '$lib/export/pdf';

	type Props = {
		html: string;
		kind: 'cv' | 'letter';
		label: string;
		page: 'a4' | 'letter';
	};

	let { html, kind, label, page }: Props = $props();

	let desk = $state<HTMLDivElement | undefined>();
	let deskWidth = $state(0);
	let paint = $state<PaperPaint | null>(null);
	let failed = $state(false);

	const pageKind = $derived(paint ? (paint.pageWidth > 600 ? 'letter' : 'a4') : page);

	const scale = $derived.by(() => {
		if (!paint || deskWidth <= 0) return 1;
		const pagePx = (paint.pageWidth * 96) / 72;
		return Math.min(1, Math.max(0.2, (deskWidth - 8) / pagePx));
	});

	$effect(() => {
		const source = html;
		const which = kind;
		let cancelled = false;
		failed = false;
		void (which === 'letter' ? layoutLetterHtml(source) : layoutCvHtml(source))
			.then((next) => {
				if (!cancelled) paint = next;
			})
			.catch(() => {
				if (!cancelled) failed = true;
			});
		return () => {
			cancelled = true;
		};
	});

	$effect(() => {
		const node = desk;
		if (!node) return;
		const measure = () => {
			deskWidth = node.clientWidth;
		};
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(node);
		return () => observer.disconnect();
	});
</script>

<div class="paper-desk" data-paper={pageKind} aria-label={label} bind:this={desk}>
	{#if failed}
		<p class="paper-desk__status">The page preview could not be drawn.</p>
	{:else if !paint}
		<div class="paper-sheet-frame"></div>
	{:else}
		{#each paint.pages as page, index (index)}
			<div
				class="paper-scale"
				style:width="{paint.pageWidth * scale}pt"
				style:height="{paint.pageHeight * scale}pt"
			>
				<article
					class="paper-page"
					style:width="{paint.pageWidth}pt"
					style:height="{paint.pageHeight}pt"
					style:transform="scale({scale})"
				>
					{#each page.rules as rule, ruleIndex (`${index}-r-${ruleIndex}`)}
						<span
							class="paper-rule"
							style:left="{rule.x}pt"
							style:top="{rule.top}pt"
							style:width="{rule.width}pt"
							style:height="{rule.thickness}pt"
						></span>
					{/each}
					{#each page.texts as text, textIndex (`${index}-t-${textIndex}`)}
						<span
							class="paper-run"
							class:paper-run--bold={text.bold}
							class:paper-run--italic={text.italic}
							style:left="{text.x}pt"
							style:top="{text.top}pt"
							style:font-size="{text.size}pt"
							style:line-height="{text.size}pt">{text.text}</span
						>
					{/each}
				</article>
			</div>
		{/each}
	{/if}
</div>

<style>
	.paper-scale {
		position: relative;
		margin: 0 auto 1rem;
	}

	.paper-page {
		position: absolute;
		top: 0;
		left: 0;
		transform-origin: top left;
		background: #fff;
		color: #111;
		box-shadow: 0 2px 10px rgba(0, 0, 0, 0.16);
		overflow: hidden;
	}

	.paper-run {
		position: absolute;
		font-family: 'Times New Roman', Times, 'Liberation Serif', serif;
		font-weight: 400;
		color: #111;
		white-space: pre;
	}

	.paper-run--bold {
		font-weight: 700;
	}

	.paper-run--italic {
		font-style: italic;
	}

	.paper-rule {
		position: absolute;
		background: #111;
	}

	.paper-desk__status {
		margin: 0;
		color: #111;
		font-family: 'Times New Roman', Times, 'Liberation Serif', serif;
	}
</style>
