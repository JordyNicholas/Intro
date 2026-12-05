<script lang="ts">
	import { Dialog as BitsDialog } from 'bits-ui';
	import Button from './Button.svelte';
	import ActionIcon from './ActionIcon.svelte';

	let {
		open = $bindable(false),
		title,
		description,
		confirmLabel,
		cancelLabel,
		confirmIntent = 'default',
		restoreEl = null,
		onConfirm
	}: {
		open?: boolean;
		title: string;
		description: string;
		confirmLabel: string;
		cancelLabel: string;
		confirmIntent?: 'default' | 'discard' | 'warning';
		restoreEl?: HTMLElement | null;
		onConfirm: () => void;
	} = $props();

	let opener: HTMLElement | null = null;
	let confirming = false;

	function rememberOpener() {
		if (restoreEl) {
			opener = restoreEl;
			return;
		}
		const active = document.activeElement;
		if (active instanceof HTMLElement && !active.closest('[role="dialog"]')) {
			opener = active;
		}
	}

	$effect(() => {
		if (open) rememberOpener();
	});

	function restoreOpener() {
		const target = opener;
		queueMicrotask(() => {
			if (target?.isConnected) target.focus();
		});
	}

	function confirm() {
		confirming = true;
		try {
			open = false;
			onConfirm();
		} finally {
			confirming = false;
		}
	}

	function dismiss() {
		open = false;
		restoreOpener();
	}

	function onOpenChange(next: boolean) {
		if (next) return;
		if (confirming) return;
		restoreOpener();
	}
</script>

<BitsDialog.Root bind:open {onOpenChange}>
	<BitsDialog.Portal>
		<BitsDialog.Overlay class="m3-dialog__overlay" />
		<BitsDialog.Content class="m3-dialog__content">
			<BitsDialog.Title class="m3-dialog__title">{title}</BitsDialog.Title>
			<BitsDialog.Description class="m3-dialog__description">{description}</BitsDialog.Description>
			<div class="m3-dialog__actions">
				<Button variant="text" class="action-cancel" onclick={dismiss}>
					<ActionIcon kind="cancel" />{cancelLabel}
				</Button>
				<Button
					variant="filled"
					class={confirmIntent === 'discard'
						? 'action-danger'
						: confirmIntent === 'warning'
							? 'action-caution'
							: ''}
					onclick={confirm}
				>
					{#if confirmIntent !== 'default'}<ActionIcon kind={confirmIntent} />{/if}
					{confirmLabel}
				</Button>
			</div>
		</BitsDialog.Content>
	</BitsDialog.Portal>
</BitsDialog.Root>
