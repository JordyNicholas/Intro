<script lang="ts">
	import { Dialog as BitsDialog } from 'bits-ui';
	import Button from './Button.svelte';

	let {
		open = $bindable(false),
		title,
		description,
		confirmLabel,
		cancelLabel,
		onConfirm
	}: {
		open?: boolean;
		title: string;
		description: string;
		confirmLabel: string;
		cancelLabel: string;
		onConfirm: () => void;
	} = $props();

	function confirm() {
		open = false;
		onConfirm();
	}

	function dismiss() {
		open = false;
	}
</script>

<BitsDialog.Root bind:open>
	<BitsDialog.Portal>
		<BitsDialog.Overlay class="m3-dialog__overlay" />
		<BitsDialog.Content class="m3-dialog__content">
			<BitsDialog.Title class="m3-dialog__title">{title}</BitsDialog.Title>
			<BitsDialog.Description class="m3-dialog__description">{description}</BitsDialog.Description>
			<div class="m3-dialog__actions">
				<Button variant="text" onclick={dismiss}>{cancelLabel}</Button>
				<Button variant="filled" onclick={confirm}>{confirmLabel}</Button>
			</div>
		</BitsDialog.Content>
	</BitsDialog.Portal>
</BitsDialog.Root>
