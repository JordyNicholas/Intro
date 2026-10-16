<script lang="ts">
	import { Button, Dialog, Snackbar, snackbar, Tabs, TextField } from 'm3-svelte';

	let name = $state('');
	let clicks = $state(0);
	let dialogOpen = $state(false);
	let tab = $state('one');
	const tabItems = [
		{ name: 'Um', value: 'one' },
		{ name: 'Dois', value: 'two' }
	];
</script>

<main data-ssr-marker="u-f0-2-path-b" data-testid="harness">
	<p class="mb-2 text-sm">Caminho B' · m3-svelte</p>
	<h1>Harness U-F0-2</h1>

	<section id="section-button" aria-labelledby="h-button">
		<h2 id="h-button">Button</h2>
		<Button data-testid="button-primary" onclick={() => (clicks += 1)}>Ação primária</Button>
		<p class="mt-2 text-sm" data-testid="button-clicks">Cliques: {clicks}</p>
	</section>

	<section id="section-textfield" aria-labelledby="h-textfield">
		<h2 id="h-textfield">TextField</h2>
		<div data-testid="textfield-wrap">
			<TextField
				label="Nome"
				bind:value={name}
				error={name.length > 0 && name.length < 2}
				data-testid="textfield-input"
			/>
			<p class="mt-1 text-sm" data-testid="textfield-support">
				{name.length > 0 && name.length < 2 ? 'Use pelo menos 2 caracteres.' : 'Como no perfil.'}
			</p>
		</div>
	</section>

	<section id="section-tabs" aria-labelledby="h-tabs">
		<h2 id="h-tabs">Tabs</h2>
		<div data-testid="tabs-list">
			<Tabs items={tabItems} bind:tab />
		</div>
		<div data-testid="tabpanel-one" hidden={tab !== 'one'}>Painel um — conteúdo do harness.</div>
		<div data-testid="tabpanel-two" hidden={tab !== 'two'}>Painel dois — conteúdo do harness.</div>
	</section>

	<section id="section-dialog" aria-labelledby="h-dialog">
		<h2 id="h-dialog">Dialog</h2>
		<Button data-testid="dialog-open" onclick={() => (dialogOpen = true)}>Abrir diálogo</Button>
		<Dialog headline="Confirmar ação" bind:open={dialogOpen} data-testid="dialog">
			Este diálogo usa m3-svelte (`showModal`) e tokens alias `--m3c-*` da semente.
			{#snippet buttons()}
				<Button variant="text" data-testid="dialog-cancel" onclick={() => (dialogOpen = false)}>
					Cancelar
				</Button>
				<Button data-testid="dialog-confirm" onclick={() => (dialogOpen = false)}>Confirmar</Button>
			{/snippet}
		</Dialog>
	</section>

	<section id="section-snackbar" aria-labelledby="h-snackbar">
		<h2 id="h-snackbar">Snackbar</h2>
		<div class="flex flex-wrap gap-2">
			<Button data-testid="snackbar-show" onclick={() => snackbar('Rascunho salvo.', undefined, true)}>
				Mostrar aviso
			</Button>
			<Button
				data-testid="snackbar-show-error"
				onclick={() => snackbar('Falha ao salvar. Corrija e tente de novo.', undefined, true)}
			>
				Mostrar erro
			</Button>
		</div>
	</section>
</main>

<div data-testid="snackbar-region">
	<Snackbar />
</div>
