<script lang="ts">
	import { Popover } from 'bits-ui';
	import { tick } from 'svelte';
	import type { ApplicationLang } from '$lib/domain/application';
	import {
		dateInUtc,
		editableDateValue,
		isCurrentDate,
		monthDayCount,
		readEditableDate
	} from '$lib/ux/profile-date';

	const autoId = $props.id();
	let {
		label,
		lang,
		value = $bindable<string | undefined>(),
		precision = 'month',
		allowCurrent = false,
		invalid = false,
		onchange,
		id = autoId
	}: {
		label: string;
		lang: ApplicationLang;
		value?: string;
		precision?: 'day' | 'month';
		allowCurrent?: boolean;
		invalid?: boolean;
		onchange?: () => void;
		id?: string;
	} = $props();

	const today = new Date();
	const todayYear = today.getFullYear();
	let open = $state(false);
	let year = $state(todayYear);
	let month = $state(today.getMonth() + 1);
	let dayFocus = $state(today.getDate());
	let calendar = $state<HTMLDivElement>();
	const pt = $derived(lang === 'pt');
	const locale = $derived(pt ? 'pt-BR' : 'en-US');
	const parsed = $derived(readEditableDate(value ?? ''));
	const monthNames = $derived(
		Array.from({ length: 12 }, (_, i) =>
			new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' }).format(
				dateInUtc(2024, i + 1, 1)
			)
		)
	);
	const minYear = $derived(Math.min(1900, parsed?.year ?? 1900));
	const maxYear = $derived(
		Math.max(todayYear + (precision === 'day' ? 10 : 30), parsed?.year ?? todayYear)
	);
	const years = $derived(Array.from({ length: maxYear - minYear + 1 }, (_, i) => maxYear - i));
	const currentLabel = $derived(pt ? 'Até o momento' : 'Present');
	const caption = $derived.by(() => {
		if (!value) return pt ? 'Selecionar data' : 'Choose date';
		if (isCurrentDate(value)) return currentLabel;
		if (!parsed?.month) return value;
		return new Intl.DateTimeFormat(locale, {
			year: 'numeric',
			month: 'short',
			...(parsed.day ? { day: 'numeric' } : {}),
			timeZone: 'UTC'
		}).format(dateInUtc(parsed.year, parsed.month, parsed.day ?? 1));
	});
	const weekdays = $derived(
		Array.from({ length: 7 }, (_, i) =>
			new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' }).format(
				dateInUtc(2024, 1, i + 1)
			)
		)
	);
	const dayLabel = $derived(
		new Intl.DateTimeFormat(locale, { dateStyle: 'full', timeZone: 'UTC' })
	);
	const firstOffset = $derived((dateInUtc(year, month, 1).getUTCDay() + 6) % 7);
	const days = $derived(Array.from({ length: monthDayCount(year, month) }, (_, i) => i + 1));

	function resetPicker(next: boolean) {
		if (!next) return;
		const date = readEditableDate(value ?? '');
		year = date?.year ?? todayYear;
		month = date?.month ?? today.getMonth() + 1;
		dayFocus = date?.day ?? Math.min(today.getDate(), monthDayCount(year, month));
	}
	function choose(next: string) {
		value = next;
		onchange?.();
		open = false;
	}
	function goMonth(step: number) {
		const next = dateInUtc(year, month + step, 1);
		const nextYear = next.getUTCFullYear();
		if (nextYear < minYear || nextYear > maxYear) return;
		year = nextYear;
		month = next.getUTCMonth() + 1;
		dayFocus = Math.min(dayFocus, monthDayCount(year, month));
	}
	async function handleDayKeys(event: KeyboardEvent, day: number) {
		const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key];
		if (!delta && !['Home', 'End', 'PageUp', 'PageDown'].includes(event.key)) return;
		event.preventDefault();
		if (delta) {
			const next = dateInUtc(year, month, day + delta);
			if (next.getUTCFullYear() < minYear || next.getUTCFullYear() > maxYear) return;
			year = next.getUTCFullYear();
			month = next.getUTCMonth() + 1;
			dayFocus = next.getUTCDate();
		} else if (event.key === 'PageUp' || event.key === 'PageDown') {
			goMonth(event.key === 'PageUp' ? -1 : 1);
		} else {
			const offset = (dateInUtc(year, month, day).getUTCDay() + 6) % 7;
			dayFocus =
				event.key === 'Home' ? Math.max(1, day - offset) : Math.min(days.length, day + 6 - offset);
		}
		await tick();
		calendar?.querySelector<HTMLButtonElement>(`[data-day="${dayFocus}"]`)?.focus();
	}
</script>

<div class="date-field">
	<label id={`${id}-label`} for={id}>{label}</label>
	<Popover.Root bind:open onOpenChange={resetPicker}>
		<Popover.Trigger
			{id}
			class="field-input date-trigger"
			aria-labelledby={`${id}-label ${id}-value`}
			aria-invalid={invalid || undefined}
		>
			<span id={`${id}-value`} class:placeholder={!value}>{caption}</span>
			<svg
				width="16"
				height="16"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="1.6"
				aria-hidden="true"
			>
				<rect x="3.5" y="5" width="17" height="15.5" rx="2.5" /><path d="M7.5 3v4m9-4v4M4 10h16" />
			</svg>
		</Popover.Trigger>
		<!-- Keep floating content inside any parent native dialog, so it remains interactive. -->
		<Popover.Content
			class="date-popup"
			role="dialog"
			aria-labelledby={`${id}-label`}
			align="start"
			sideOffset={6}
			collisionPadding={10}
			strategy="fixed"
		>
			<div class="date-navigation">
				{#if precision === 'day'}
					<button
						type="button"
						class="calendar-arrow"
						aria-label={pt ? 'Mês anterior' : 'Previous month'}
						disabled={year === minYear && month === 1}
						onclick={() => goMonth(-1)}>‹</button
					>
				{/if}
				{#if precision === 'day'}
					<select
						class="field-input"
						bind:value={month}
						aria-label={pt ? 'Mês' : 'Month'}
						onchange={() => {
							dayFocus = Math.min(dayFocus, days.length);
						}}
					>
						{#each monthNames as name, i (name)}<option value={i + 1}>{name}</option>{/each}
					</select>
				{/if}
				<select
					class="field-input"
					bind:value={year}
					aria-label={pt ? 'Ano' : 'Year'}
					onchange={() => {
						dayFocus = Math.min(dayFocus, days.length);
					}}
				>
					{#each years as option (option)}<option value={option}>{option}</option>{/each}
				</select>
				{#if precision === 'day'}
					<button
						type="button"
						class="calendar-arrow"
						aria-label={pt ? 'Próximo mês' : 'Next month'}
						disabled={year === maxYear && month === 12}
						onclick={() => goMonth(1)}>›</button
					>
				{/if}
			</div>
			{#if precision === 'day'}
				<div
					class="calendar"
					bind:this={calendar}
					role="group"
					aria-label={`${monthNames[month - 1]} ${year}`}
				>
					{#each weekdays as weekday (weekday)}
						<span class="weekday" aria-hidden="true">{weekday.slice(0, 2)}</span>
					{/each}
					{#each days as day (day)}
						{@const selected =
							parsed?.year === year && parsed.month === month && parsed.day === day}
						<button
							type="button"
							class="date-option"
							data-day={day}
							aria-pressed={selected}
							tabindex={dayFocus === day ? 0 : -1}
							aria-label={dayLabel.format(dateInUtc(year, month, day))}
							style:grid-column={day === 1 ? firstOffset + 1 : undefined}
							onkeydown={(event) => handleDayKeys(event, day)}
							onclick={() => choose(editableDateValue(year, month, day))}>{day}</button
						>
					{/each}
				</div>
			{:else}
				<div class="months" role="group" aria-label={pt ? 'Mês' : 'Month'}>
					{#each monthNames as name, i (name)}
						<button
							type="button"
							class="date-option"
							aria-pressed={parsed?.year === year && parsed.month === i + 1}
							onclick={() => choose(editableDateValue(year, i + 1))}>{name}</button
						>
					{/each}
				</div>
			{/if}
			<div class="date-actions">
				{#if value}<button type="button" class="btn-outline" onclick={() => choose('')}
						>{pt ? 'Limpar' : 'Clear'}</button
					>{/if}
				{#if precision === 'month'}<button
						type="button"
						class="btn-outline"
						onclick={() => choose(editableDateValue(year))}
						>{pt ? 'Somente o ano' : 'Use year only'}</button
					>{/if}
				{#if allowCurrent}<button
						type="button"
						class="btn-outline"
						onclick={() => choose('Present')}>{currentLabel}</button
					>{/if}
			</div>
		</Popover.Content>
	</Popover.Root>
</div>

<style>
	.date-field {
		display: grid;
		gap: 0.375rem;
		min-width: 0;
	}
	label {
		font-size: 0.875rem;
		font-weight: 600;
	}
	.date-field :global(.date-trigger) {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.45rem;
		text-align: start;
		min-height: 44px;
		min-width: 0;
	}
	:global(.date-trigger) span {
		overflow-wrap: anywhere;
	}
	svg {
		flex: none;
	}
	.placeholder {
		color: var(--ink-muted);
	}
	.date-field :global(.date-popup) {
		z-index: 30;
		width: min(21rem, calc(100vw - 24px));
		max-height: var(--bits-popover-content-available-height, 80vh);
		overflow: auto;
		padding: 0.75rem;
		border: 1px solid var(--rule);
		border-radius: var(--md-sys-shape-corner-large);
		background: var(--surface);
		color: var(--ink);
		box-shadow: var(--md-sys-elevation-level3);
	}
	.date-navigation {
		display: flex;
		gap: 0.375rem;
		margin-block-end: 0.65rem;
	}
	.date-navigation select {
		min-width: 0;
		width: auto;
		flex: 1 1 auto;
	}
	.calendar,
	.months {
		display: grid;
		gap: 0.125rem;
	}
	.calendar {
		grid-template-columns: repeat(7, minmax(0, 1fr));
	}
	.months {
		grid-template-columns: repeat(3, minmax(0, 1fr));
	}
	.weekday {
		text-align: center;
		font-size: 0.75rem;
		color: var(--ink-muted);
	}
	.date-option,
	.calendar-arrow {
		color: inherit;
		min-height: 36px;
		border: 1px solid transparent;
		border-radius: 0.65rem;
		background: transparent;
		text-transform: capitalize;
	}
	.calendar-arrow {
		min-width: 36px;
		font-size: 1.3rem;
	}
	.calendar-arrow:disabled {
		opacity: 0.5;
	}
	.date-option:hover,
	.calendar-arrow:hover:not(:disabled) {
		background: var(--canvas-muted);
	}
	.date-option[aria-pressed='true'] {
		background: var(--accent-soft);
		border-color: var(--accent);
		font-weight: 700;
	}
	.date-actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.375rem;
		margin-block-start: 0.65rem;
	}
	.date-actions button {
		font-size: 0.8rem;
	}
	@media (prefers-reduced-motion: no-preference) {
		.date-field :global(.date-popup[data-state='open']) {
			animation: date-in 160ms ease-out both;
		}
	}
	@keyframes date-in {
		from {
			opacity: 0;
			translate: 0 -4px;
		}
	}
</style>
