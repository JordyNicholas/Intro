<script lang="ts">
	import BrandLockup from '$lib/components/brand/BrandLockup.svelte';
	import BrandMark from '$lib/components/brand/BrandMark.svelte';
	import BusyBar from '$lib/components/BusyBar.svelte';
	import LetterEditor from '$lib/components/LetterEditor.svelte';
	import NoticeRegion from '$lib/components/NoticeRegion.svelte';
	import LetterTemplatePicker from '$lib/components/letter/LetterTemplatePicker.svelte';
	import SampleCvDialog from '$lib/components/cv/SampleCvDialog.svelte';
	import TemplatePicker from '$lib/components/cv/TemplatePicker.svelte';
	import TemplatePreview from '$lib/components/cv/TemplatePreview.svelte';
	import StudioLangToggle from '$lib/components/studio/StudioLangToggle.svelte';
	import StudioNav from '$lib/components/studio/StudioNav.svelte';
	import ThemeToggle from '$lib/components/studio/ThemeToggle.svelte';
	import {
		harnessBlankCvTemplate,
		harnessCvTemplate,
		harnessCvTemplates,
		harnessLetterHtml,
		harnessLetterTemplate,
		harnessLetterTemplates,
		harnessNoticeFail,
		harnessNoticeOk,
		HARNESS_SAMPLE
	} from './fixtures';
	import { pinSpecimen } from './pin';
	import type { HarnessComponentId, HarnessState } from './matrix';

	let { component, state: specimenState }: { component: HarnessComponentId; state: HarnessState } =
		$props();

	const cv = harnessCvTemplate();
	const blank = harnessBlankCvTemplate();
	const letter = harnessLetterTemplate();
	let pickedCv = $state(cv.id);
	let pickedLetter = $state(letter.id);
</script>

<div class="harness-specimen" use:pinSpecimen={{ component, state: specimenState }}>
	{#if component === 'theme-toggle'}
		<ThemeToggle previewPreference="light" />
	{:else if component === 'studio-lang-toggle'}
		<StudioLangToggle />
	{:else if component === 'studio-nav'}
		<StudioNav orientation="horizontal" />
	{:else if component === 'brand-mark'}
		<BrandMark size="md" />
	{:else if component === 'brand-lockup'}
		<BrandLockup size="md" />
	{:else if component === 'busy-bar'}
		<BusyBar label="Working…" />
	{:else if component === 'notice-region'}
		{#if specimenState === 'empty'}
			<NoticeRegion previewItems={[]} />
		{:else if specimenState === 'error'}
			<NoticeRegion previewItems={harnessNoticeFail()} />
		{:else}
			<NoticeRegion previewItems={harnessNoticeOk()} />
		{/if}
	{:else if component === 'template-preview'}
		{#if specimenState === 'empty'}
			<TemplatePreview template={blank} size="md" />
		{:else}
			<TemplatePreview template={cv} size="md" onOpenSample={() => undefined} />
		{/if}
	{:else if component === 'template-picker'}
		<TemplatePicker
			templates={specimenState === 'empty' ? [] : harnessCvTemplates()}
			selectedId={pickedCv}
			onSelect={(id) => (pickedCv = id)}
		/>
	{:else if component === 'letter-template-picker'}
		<LetterTemplatePicker
			templates={specimenState === 'empty' ? [] : harnessLetterTemplates()}
			selectedId={pickedLetter}
			onSelect={(id) => (pickedLetter = id)}
		/>
	{:else if component === 'sample-cv-dialog'}
		<SampleCvDialog template={cv} open={specimenState !== 'empty'} onClose={() => undefined} />
	{:else if component === 'letter-editor'}
		<div class="paper-sheet p-3">
			<LetterEditor html={specimenState === 'empty' ? '' : harnessLetterHtml()} />
		</div>
	{:else if component === 'btn-primary'}
		<button type="button" class="btn-primary" disabled={specimenState === 'disabled'}
			>Continue</button
		>
	{:else if component === 'btn-secondary'}
		<button type="button" class="btn-secondary" disabled={specimenState === 'disabled'}
			>Cancel</button
		>
	{:else if component === 'btn-outline'}
		<button type="button" class="btn-outline" disabled={specimenState === 'disabled'}>Browse</button
		>
	{:else if component === 'field-input'}
		<label class="block w-full max-w-sm">
			<span class="mb-1 block text-xs font-semibold uppercase tracking-[0.08em] text-ink-muted"
				>{HARNESS_SAMPLE.role}</span
			>
			<input
				class="field-input"
				value={specimenState === 'empty' ? '' : HARNESS_SAMPLE.fullName}
				placeholder="Jane Doe"
				disabled={specimenState === 'disabled'}
				aria-invalid={specimenState === 'error'}
			/>
			{#if specimenState === 'error'}
				<p class="status-note" data-tone="fail" role="alert">
					<span class="status-note__label">Issue</span>
					Name is required.
				</p>
			{/if}
		</label>
	{:else if component === 'chip-btn'}
		<button
			type="button"
			class={specimenState === 'error' ? 'chip-btn border-danger text-danger' : 'chip-btn'}
			disabled={specimenState === 'disabled'}>{HARNESS_SAMPLE.company}</button
		>
	{/if}
</div>
