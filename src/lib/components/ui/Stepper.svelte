<script lang="ts">
	import { stepIndex, type WizardStepId } from '$lib/ux/wizard-validate';

	let {
		current,
		label,
		steps
	}: {
		current: WizardStepId;
		label: string;
		steps: readonly { id: WizardStepId; label: string }[];
	} = $props();

	const currentIndex = $derived(stepIndex(current));
</script>

<ol class="m3-stepper" aria-label={label}>
	{#each steps as s, i (s.id)}
		<li
			class="m3-stepper__item m3-state-layer"
			data-active={current === s.id}
			data-done={currentIndex > i}
			aria-current={current === s.id ? 'step' : undefined}
		>
			<span class="m3-stepper__index" aria-hidden="true">{i + 1}</span>
			<span class="m3-stepper__label">{s.label}</span>
		</li>
	{/each}
</ol>
