<script lang="ts">
	import Button from '../lib/components/Button.svelte';
	import TextField from '../lib/components/TextField.svelte';
	import M3Dialog from '../lib/components/M3Dialog.svelte';
	import M3Tabs from '../lib/components/M3Tabs.svelte';
	import Snackbar from '../lib/components/Snackbar.svelte';

	let name = $state('');
	let snackMessage = $state('');
	let snackTone = $state<'ok' | 'error'>('ok');
	let clicks = $state(0);

	function showOk() {
		snackTone = 'ok';
		snackMessage = 'Rascunho salvo.';
	}

	function showError() {
		snackTone = 'error';
		snackMessage = 'Falha ao salvar. Corrija e tente de novo.';
	}
</script>

<main data-ssr-marker="u-f0-2-path-a" data-testid="harness">
	<p class="mb-2 font-sans text-sm text-on-surface-variant">Caminho A · Bits UI + tokens MCU</p>
	<h1>Harness U-F0-2</h1>

	<section id="section-button" aria-labelledby="h-button">
		<h2 id="h-button">Button</h2>
		<Button data-testid="button-primary" onclick={() => (clicks += 1)}>
			Ação primária
		</Button>
		<p class="mt-2 font-sans text-sm" data-testid="button-clicks">Cliques: {clicks}</p>
	</section>

	<section id="section-textfield" aria-labelledby="h-textfield">
		<h2 id="h-textfield">TextField</h2>
		<TextField
			id="candidate-name"
			label="Nome"
			bind:value={name}
			supporting="Como no perfil."
			error={name.length > 0 && name.length < 2 ? 'Use pelo menos 2 caracteres.' : ''}
		/>
	</section>

	<section id="section-tabs" aria-labelledby="h-tabs">
		<h2 id="h-tabs">Tabs</h2>
		<M3Tabs />
	</section>

	<section id="section-dialog" aria-labelledby="h-dialog">
		<h2 id="h-dialog">Dialog</h2>
		<M3Dialog />
	</section>

	<section id="section-snackbar" aria-labelledby="h-snackbar">
		<h2 id="h-snackbar">Snackbar</h2>
		<div class="flex flex-wrap gap-2">
			<Button data-testid="snackbar-show" onclick={showOk}>Mostrar aviso</Button>
			<Button data-testid="snackbar-show-error" onclick={showError}>Mostrar erro</Button>
		</div>
	</section>
</main>

<Snackbar bind:message={snackMessage} bind:tone={snackTone} />
