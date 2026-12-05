<script lang="ts">
	import { Combobox } from 'bits-ui';
	import { tick } from 'svelte';
	import { slide } from 'svelte/transition';
	import { prefersReducedMotion, standardFastEffects } from '$lib/ux/motion';
	import { WORKSPACE_MOTION_MS } from '$lib/ux/workspace-motion';
	import type { ApplicationLang } from '$lib/domain/application';
	import { cityQuery, MAX_CITY_QUERY, MIN_CITY_QUERY } from '$lib/profile/photon';

	let {
		label,
		lang,
		value = $bindable<string | undefined>()
	}: {
		label: string;
		lang: ApplicationLang;
		value?: string;
	} = $props();

	const id = $props.id();
	const pt = $derived(lang === 'pt');
	let shown = $state(false);
	let query = $state('');
	let menuOpen = $state(false);
	let options = $state<string[]>([]);
	let searchStatus = $state<
		'waiting' | 'loading' | 'ready' | 'disabled' | 'unavailable' | 'invalid'
	>('waiting');
	let opener: HTMLButtonElement;

	async function toggleSearch() {
		shown = !shown;
		if (shown) {
			query = '';
			menuOpen = false;
			await tick();
			document.getElementById(`${id}-place-search`)?.focus();
		} else {
			opener.focus();
		}
	}

	function choose(next: string) {
		if (!options.includes(next)) return;
		value = next;
		shown = false;
		opener.focus();
	}

	$effect(() => {
		const draft = query.trim();
		const search = cityQuery(draft);
		const language = lang;
		options = [];
		searchStatus = 'waiting';
		if (!shown || draft.length < MIN_CITY_QUERY) return;
		if (!search) {
			searchStatus = 'invalid';
			return;
		}

		const controller = new AbortController();
		const timer = setTimeout(async () => {
			searchStatus = 'loading';
			try {
				const response = await fetch('/api/profile/location-suggestions', {
					method: 'POST',
					headers: { 'content-type': 'application/json' },
					body: JSON.stringify({ query: search, lang: language }),
					signal: controller.signal
				});
				const result = (await response.json()) as { status?: string; labels?: unknown };
				if (controller.signal.aborted) return;
				if (response.ok && result.status === 'ok' && Array.isArray(result.labels)) {
					options = result.labels
						.filter((label): label is string => typeof label === 'string')
						.slice(0, 6);
					searchStatus = 'ready';
				} else {
					searchStatus =
						result.status === 'disabled'
							? 'disabled'
							: result.status === 'invalid'
								? 'invalid'
								: 'unavailable';
				}
			} catch {
				if (!controller.signal.aborted) searchStatus = 'unavailable';
			}
		}, 350);
		return () => {
			clearTimeout(timer);
			controller.abort();
		};
	});
</script>

<div class="location-field">
	<label class="text-sm font-medium text-ink" for={id}>{label}</label>
	<input class="field-input" {id} bind:value />
	<button
		type="button"
		class="btn-outline location-toggle"
		aria-expanded={shown}
		aria-controls={shown ? `${id}-search-panel` : undefined}
		bind:this={opener}
		onclick={toggleSearch}
	>
		{shown
			? pt
				? 'Fechar busca de cidades'
				: 'Close city search'
			: pt
				? 'Buscar cidade online'
				: 'Search cities online'}
	</button>
	{#if shown}
		<div
			id={`${id}-search-panel`}
			class="location-search"
			transition:slide={{
				duration: prefersReducedMotion() ? 0 : WORKSPACE_MOTION_MS,
				easing: standardFastEffects
			}}
			onoutrostart={(event) => {
				(event.currentTarget as HTMLElement).inert = true;
			}}
			onintrostart={(event) => {
				(event.currentTarget as HTMLElement).inert = false;
			}}
		>
			<p id={`${id}-search-hint`} class="text-sm text-ink-muted">
				{pt
					? 'A consulta é enviada ao serviço de localização configurado. Pesquise por cidade ou região, não por endereço.'
					: 'Your search goes to the configured location service. Enter a city or region, not a street address.'}
			</p>
			<Combobox.Root
				type="single"
				bind:open={menuOpen}
				inputValue={query}
				items={options.map((value) => ({ value, label: value }))}
				onValueChange={choose}
			>
				<Combobox.Input
					id={`${id}-place-search`}
					class="field-input"
					aria-label={pt ? 'Cidade ou região' : 'City or region'}
					aria-describedby={`${id}-search-hint`}
					maxlength={MAX_CITY_QUERY}
					autocomplete="off"
					oninput={(event) => {
						query = event.currentTarget.value;
						menuOpen = Boolean(cityQuery(query));
					}}
				/>
				<Combobox.ContentStatic class="location-results">
					{#each options as option (option)}
						<Combobox.Item class="location-option" value={option} label={option}
							>{option}</Combobox.Item
						>
					{/each}
				</Combobox.ContentStatic>
			</Combobox.Root>
			<div role="status" class="text-sm text-ink-muted">
				{#if searchStatus === 'waiting'}
					{pt ? 'Digite pelo menos 3 caracteres.' : 'Type at least 3 characters.'}
				{:else if searchStatus === 'loading'}
					{pt ? 'Buscando cidades…' : 'Searching cities…'}
				{:else if searchStatus === 'disabled'}
					{pt
						? 'A busca online não está configurada. Você ainda pode digitar o local acima.'
						: 'Online search isn’t configured. You can still enter your location above.'}
				{:else if searchStatus === 'unavailable'}
					{pt
						? 'Busca indisponível. Digite o local manualmente.'
						: 'Search unavailable. You can still enter the location manually.'}
				{:else if searchStatus === 'invalid'}
					{pt ? 'Use apenas o nome da cidade ou região.' : 'Use just the city or region name.'}
				{:else}
					{options.length
						? pt
							? 'Selecione um resultado.'
							: 'Choose a result.'
						: pt
							? 'Nenhum local encontrado.'
							: 'No places found.'}
				{/if}
			</div>
		</div>
	{/if}
</div>

<style>
	.location-field {
		min-width: 0;
		display: grid;
		gap: 0.4rem;
	}
	.location-toggle {
		justify-self: start;
		font-size: 0.8rem;
	}
	.location-search {
		display: grid;
		gap: 0.5rem;
		border: 1px solid var(--rule);
		border-radius: var(--md-sys-shape-corner-medium);
		padding: 0.75rem;
	}
	.location-search :global(.location-results) {
		max-height: 12rem;
		overflow-y: auto;
	}
	.location-search :global(.location-option) {
		min-height: 44px;
		padding: 0.65rem;
		border-radius: var(--md-sys-shape-corner-small);
		cursor: pointer;
	}
	.location-search :global(.location-option[data-highlighted]) {
		background: var(--accent-soft);
		outline: 1px solid var(--accent);
		outline-offset: -1px;
	}
</style>
