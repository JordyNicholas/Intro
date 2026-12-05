<script lang="ts">
	import { onMount } from 'svelte';
	import { countries } from 'svelte-tel-input/assets';
	import type { CountryCode } from 'svelte-tel-input/types';
	import type { ApplicationLang } from '$lib/domain/application';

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
	const countryLabel = $derived(pt ? 'Código do país' : 'Country calling code');
	let country = $state<CountryCode | null>(null);
	let showHint = $state(false);
	let edited = false;
	let revision = 0;
	let disposed = false;
	let formatter: typeof import('$lib/profile/phone-number') | undefined;
	let formatterRequest: Promise<typeof import('$lib/profile/phone-number') | undefined> | undefined;

	function prepareFormatter() {
		formatterRequest ??= import('$lib/profile/phone-number')
			.then((module) => (formatter = module))
			.catch(() => undefined);
		return formatterRequest;
	}

	const countryOptions = $derived.by(() => {
		const locale = pt ? 'pt-BR' : 'en';
		const names = new Intl.DisplayNames([locale], { type: 'region' });
		const sort = new Intl.Collator(locale);
		return countries
			.map(({ iso2, name, dialCode }) => {
				const display = names.of(iso2);
				const label = !display || display === iso2 ? name : display;
				return { iso2, label, dialCode };
			})
			.sort((a, b) => sort.compare(a.label, b.label));
	});

	onMount(() => {
		// Infer only unambiguous calling codes without downloading the validation data.
		const raw = value?.trimStart();
		if (raw?.startsWith('+')) {
			const digits = raw.slice(1).replace(/\D/g, '');
			const candidates = countries.filter(({ dialCode }) =>
				digits.startsWith(dialCode.replace(/\D/g, ''))
			);
			if (candidates.length === 1) country = candidates[0].iso2;
		}
		return () => {
			disposed = true;
		};
	});

	function update(raw: string) {
		value = raw;
		edited = true;
		revision++;
		showHint = false;
		if (raw.trim()) void prepareFormatter();
	}

	function chooseCountry(next: CountryCode | null) {
		country = next;
		revision++;
		showHint = false;
		if (edited) formatEdit();
	}

	function formatEdit() {
		if (!edited || !value?.trim()) return;
		const raw = value;
		const selected = country;
		const current = revision;
		const apply = (module: typeof formatter) => {
			if (!module || disposed || current !== revision || value !== raw) return;
			const result = module.formatProfilePhone(raw, selected);
			showHint = !result.verified;
			if (result.verified) {
				value = result.value;
				country = result.country;
			}
		};
		if (formatter) apply(formatter);
		else void prepareFormatter().then(apply);
	}
</script>

<div class="profile-phone space-y-1.5">
	<label for={`${id}-number`} class="block text-sm font-medium text-ink">{label}</label>
	<div class="profile-phone-controls">
		<select
			class="field-input"
			aria-label={countryLabel}
			value={country ?? ''}
			onchange={(event) => chooseCountry((event.currentTarget.value || null) as CountryCode | null)}
		>
			<option value="">{pt ? 'País' : 'Country code'}</option>
			{#each countryOptions as option (option.iso2)}
				<option value={option.iso2}>{option.label} (+{option.dialCode})</option>
			{/each}
		</select>
		<input
			id={`${id}-number`}
			class="field-input"
			type="tel"
			autocomplete="tel"
			onfocus={() => {
				void prepareFormatter();
			}}
			value={value ?? ''}
			aria-describedby={showHint ? `${id}-hint` : undefined}
			oninput={(event) => update(event.currentTarget.value)}
			onblur={formatEdit}
		/>
	</div>
	{#if showHint}
		<p id={`${id}-hint`} class="text-sm text-ink-muted" role="status">
			{pt
				? 'Confira o código do país, se necessário. Você pode manter o número como foi digitado.'
				: 'Check the country code if needed. You can keep the number as entered.'}
		</p>
	{/if}
</div>

<style>
	.profile-phone {
		min-width: 0;
	}
	.profile-phone-controls {
		display: grid;
		grid-template-columns: minmax(5.25rem, 7.75rem) minmax(0, 1fr);
		gap: 0.5rem;
	}
	.profile-phone-controls > * {
		min-width: 0;
	}
</style>
