<script lang="ts">
	import type { CvTemplate } from '$lib/domain/template';
	import type { LetterTemplate } from '$lib/domain/letter-template';
	import TemplatePicker from '$lib/components/cv/TemplatePicker.svelte';
	import LetterTemplatePicker from '$lib/components/letter/LetterTemplatePicker.svelte';
	import GenerationView from '$lib/components/GenerationView.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import Dialog from '$lib/components/ui/Dialog.svelte';
	import {
		generationOwnsError,
		tailorConfirmCopy,
		tailorReviseCopy,
		type TailorConfirmKind,
		type TailorReviseLang
	} from '$lib/ui/tailor-revise-view';
	import type { GenerationViewModel } from '$lib/ui/generation-view';

	type Props = {
		lang?: TailorReviseLang;
		documentLang: string;
		showCv: boolean;
		showLetter: boolean;
		dualOutputs?: boolean;
		reviewDone?: boolean;
		cvHtml?: string | null;
		letterHtml?: string | null;
		cvView?: GenerationViewModel | null;
		letterView?: GenerationViewModel | null;
		busyCv?: boolean;
		busyLetter?: boolean;
		error?: string | null;
		errorScope?: 'cv' | 'letter' | 'revise-cv' | 'revise-letter' | null;
		templates: CvTemplate[];
		letterTemplates: LetterTemplate[];
		selectedTemplateId: string;
		selectedLetterTemplateId: string;
		cvGenerateButton?: HTMLButtonElement | null;
		letterGenerateButton?: HTMLButtonElement | null;
		onSelectTemplate: (id: string) => void;
		onSelectLetterTemplate: (id: string) => void;
		onGenerateCv: () => void;
		onGenerateLetter: () => void;
		onCancelCv: () => void;
		onCancelLetter: () => void;
	};

	let {
		lang = 'en',
		documentLang,
		showCv,
		showLetter,
		dualOutputs = false,
		reviewDone = true,
		cvHtml = null,
		letterHtml = null,
		cvView = null,
		letterView = null,
		busyCv = false,
		busyLetter = false,
		error = null,
		errorScope = null,
		templates,
		letterTemplates,
		selectedTemplateId,
		selectedLetterTemplateId,
		cvGenerateButton = $bindable(null),
		letterGenerateButton = $bindable(null),
		onSelectTemplate,
		onSelectLetterTemplate,
		onGenerateCv,
		onGenerateLetter,
		onCancelCv,
		onCancelLetter
	}: Props = $props();

	const copy = $derived(tailorReviseCopy(lang));
	const generationPending = $derived(busyCv || busyLetter);
	let confirmOpen = $state(false);
	let confirmKind = $state<TailorConfirmKind>('regenerate-cv');
	let pendingTemplateId = $state<string | null>(null);
	const confirmCopy = $derived(tailorConfirmCopy(confirmKind, lang));

	function openConfirm(kind: TailorConfirmKind, templateId: string | null = null) {
		confirmKind = kind;
		pendingTemplateId = templateId;
		confirmOpen = true;
	}

	function requestGenerateCv() {
		if (generationPending || !reviewDone) return;
		if (cvHtml) {
			openConfirm('regenerate-cv');
			return;
		}
		onGenerateCv();
	}

	function requestGenerateLetter() {
		if (generationPending || !reviewDone) return;
		if (letterHtml) {
			openConfirm('regenerate-letter');
			return;
		}
		onGenerateLetter();
	}

	function requestSelectTemplate(id: string) {
		if (id === selectedTemplateId) return;
		if (cvHtml) {
			openConfirm('change-cv', id);
			return;
		}
		onSelectTemplate(id);
	}

	function requestSelectLetterTemplate(id: string) {
		if (id === selectedLetterTemplateId) return;
		if (letterHtml) {
			openConfirm('change-letter', id);
			return;
		}
		onSelectLetterTemplate(id);
	}

	function confirmAction() {
		const kind = confirmKind;
		const templateId = pendingTemplateId;
		pendingTemplateId = null;
		if (kind === 'regenerate-cv' || kind === 'regenerate-letter') {
			if (generationPending || !reviewDone) return;
			if (kind === 'regenerate-cv') onGenerateCv();
			else onGenerateLetter();
		} else if (kind === 'change-cv' && templateId) onSelectTemplate(templateId);
		else if (kind === 'change-letter' && templateId) onSelectLetterTemplate(templateId);
	}
</script>

<section
	id="generate"
	class="scroll-mt-24 space-y-6 border-t border-rule/70 pt-8"
	aria-labelledby="generate-heading"
	data-tailor-revise
>
	<div class="space-y-1">
		<p class="text-xs font-semibold uppercase tracking-[0.14em] text-accent">
			{copy.generateEyebrow}
		</p>
		<h2 id="generate-heading" tabindex="-1" class="font-display text-xl font-semibold">
			{copy.buildDrafts}
		</h2>
		<p class="text-sm text-ink-muted">
			{copy.generateLead(documentLang.toUpperCase())}
			{#if dualOutputs}
				{copy.dualRow}
			{/if}
		</p>
	</div>

	{#if dualOutputs && generationPending}
		<p class="status-note" role="status" data-draft-generation-wait>
			{busyCv ? copy.waitForCv : copy.waitForLetter}
		</p>
	{/if}

	<section class="space-y-2" data-tailor-guide aria-labelledby="tailor-guide-heading">
		<h3 id="tailor-guide-heading" class="text-sm font-medium text-ink">{copy.guideTitle}</h3>
		<ul class="list-disc space-y-1 pl-5 text-sm text-ink-muted">
			<li>{copy.guideGenerate}</li>
			<li>{copy.guideRegenerate}</li>
			<li>{copy.guideCancel}</li>
			<li>{copy.guideRewrite}</li>
		</ul>
	</section>

	<div class="space-y-6">
		{#if showCv}
			<div class="min-w-0 space-y-3 border-t border-rule/40 pt-4 lg:border-t-0 lg:pt-0">
				<div class="flex flex-wrap items-baseline justify-between gap-2">
					<h3 class="font-display text-lg font-semibold">{copy.cv}</h3>
					<p class="text-xs uppercase tracking-[0.1em] text-ink-muted">
						{cvHtml ? copy.draftReady : copy.notGenerated}
					</p>
				</div>
				<TemplatePicker
					{templates}
					selectedId={selectedTemplateId}
					onSelect={requestSelectTemplate}
					browseHref="/app/templates"
					browseLabel={copy.browseTemplates}
					{lang}
				/>
				<Button
					variant="filled"
					bind:buttonEl={cvGenerateButton}
					disabled={generationPending || !reviewDone}
					onclick={requestGenerateCv}
				>
					{busyCv ? copy.generating : cvHtml ? copy.regenerateCv : copy.generateCv}
				</Button>
				{#if error && errorScope === 'cv' && !generationOwnsError(cvView)}
					<p id="action-error-cv" tabindex="-1" class="status-note" data-tone="fail" role="alert">
						<span class="status-note__label">{copy.issue}</span>
						{error}
					</p>
				{/if}
				{#if cvView}
					<GenerationView view={cvView} scope="cv" {lang} onCancel={onCancelCv} />
				{/if}
			</div>
		{/if}

		{#if showLetter}
			<div
				class="min-w-0 space-y-3 border-t border-rule/40 pt-4 lg:border-t-0 lg:pt-0 {showCv &&
				!dualOutputs
					? 'border-t border-rule/50 pt-6'
					: ''}"
			>
				<div class="flex flex-wrap items-baseline justify-between gap-2">
					<h3 class="font-display text-lg font-semibold">{copy.coverLetter}</h3>
					<p class="text-xs uppercase tracking-[0.1em] text-ink-muted">
						{letterHtml ? copy.draftReady : copy.notGenerated}
					</p>
				</div>
				<LetterTemplatePicker
					templates={letterTemplates}
					selectedId={selectedLetterTemplateId}
					onSelect={requestSelectLetterTemplate}
					{lang}
				/>
				<Button
					variant="filled"
					bind:buttonEl={letterGenerateButton}
					disabled={generationPending || !reviewDone}
					onclick={requestGenerateLetter}
				>
					{busyLetter ? copy.generating : letterHtml ? copy.regenerateLetter : copy.generateLetter}
				</Button>
				{#if error && errorScope === 'letter' && !generationOwnsError(letterView)}
					<p
						id="action-error-letter"
						tabindex="-1"
						class="status-note"
						data-tone="fail"
						role="alert"
					>
						<span class="status-note__label">{copy.issue}</span>
						{error}
					</p>
				{/if}
				{#if letterView}
					<GenerationView view={letterView} scope="letter" {lang} onCancel={onCancelLetter} />
				{/if}
			</div>
		{/if}
	</div>
</section>

<Dialog
	bind:open={confirmOpen}
	title={confirmCopy.title}
	description={confirmCopy.description}
	confirmIntent={confirmKind.startsWith('regenerate-') ? 'discard' : 'warning'}
	confirmLabel={confirmCopy.confirmLabel}
	cancelLabel={copy.cancel}
	onConfirm={confirmAction}
/>
