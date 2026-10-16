<script lang="ts">
	import { Dialog } from 'bits-ui';

	let {
		open = $bindable(false)
	}: {
		open?: boolean;
	} = $props();
</script>

<Dialog.Root bind:open>
	<Dialog.Trigger
		class="btn-m3-filled"
		data-testid="dialog-open"
	>
		Abrir diálogo
	</Dialog.Trigger>
	<Dialog.Portal>
		<Dialog.Overlay class="fixed inset-0 z-40 bg-scrim/32" data-testid="dialog-overlay" />
		<Dialog.Content
			class="fixed left-1/2 top-1/2 z-50 w-[min(100%-2rem,28rem)] -translate-x-1/2 -translate-y-1/2 rounded-xl bg-surface-container-high p-6 shadow-lg"
			data-testid="dialog"
		>
			<Dialog.Title class="mb-2 font-sans text-2xl text-on-surface" data-testid="dialog-title">
				Confirmar ação
			</Dialog.Title>
			<Dialog.Description class="mb-6 font-sans text-sm text-on-surface-variant">
				Este diálogo usa Bits UI (foco, Esc, ARIA) e tokens M3 gerados da semente.
			</Dialog.Description>
			<div class="flex justify-end gap-2">
				<Dialog.Close
					class="inline-flex min-h-10 items-center rounded-full px-4 font-sans text-sm font-medium text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
					data-testid="dialog-cancel"
				>
					Cancelar
				</Dialog.Close>
				<Dialog.Close class="btn-m3-filled" data-testid="dialog-confirm">Confirmar</Dialog.Close>
			</div>
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>
