<script lang="ts">
	import type { StepId, StepPosition } from '$lib/job/wizard-state';

	let {
		current,
		label,
		steps,
		position,
		caption,
		liveText = ''
	}: {
		current: StepId;
		label: string;
		steps: readonly { id: StepId; label: string }[];
		position: StepPosition;
		caption: string;
		liveText?: string;
	} = $props();
</script>

<div class="m3-stepper-wrap">
	<p class="m3-stepper__caption" data-stepper-caption>{caption}</p>
	<p class="sr-only" aria-live="polite" aria-atomic="true" data-stepper-live>{liveText}</p>
	<ol class="m3-stepper" aria-label={label}>
		{#each steps as s, i (s.id)}
			<li
				class="m3-stepper__item"
				data-active={current === s.id}
				data-done={position.index - 1 > i}
				aria-current={current === s.id ? 'step' : undefined}
			>
				<span class="m3-stepper__index" aria-hidden="true">{i + 1}</span>
				<span class="m3-stepper__label">{s.label}</span>
			</li>
		{/each}
	</ol>
</div>
