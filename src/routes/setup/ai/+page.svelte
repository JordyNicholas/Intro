<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { getContext, onMount } from 'svelte';
	import { SvelteURLSearchParams } from 'svelte/reactivity';
	import {
		DEFAULT_ENDPOINTS,
		DEFAULT_MODELS,
		PROVIDERS_BY_KIND,
		type AiConnection,
		type AiKind,
		type ConnectionTestResult
	} from '$lib/domain/ai-connection';
	import {
		saveConnection,
		loadConnection,
		connectionLabel,
		hasConfiguredConnection,
		connectionMissingApiKey
	} from '$lib/ai/connection-store';
	import { GEMINI_SUGGESTED_MODELS } from '$lib/ai/gemini-model';
	import {
		CLI_MODEL_PAGE_SIZE,
		CLI_MODEL_SORT_OPTIONS,
		prepareCliModelList,
		type CliModelSort
	} from '$lib/ai/cli-model-list';
	import { suggestedModelsFor } from '$lib/ai/suggested-models';
	import { confirmInterrupt } from '$lib/ux/confirm-interrupt';
	import { STUDIO_LANG_CONTEXT, type StudioLangContext } from '$lib/ux/studio-lang';
	import { studioCopy } from '$lib/ux/studio-copy';
	import { isAbortError, openWait } from '$lib/ux/wait-signal';
	import BusyBar from '$lib/components/BusyBar.svelte';
	import ErrorCard from '$lib/components/ErrorCard.svelte';
	import { connectionErrorSurface } from '$lib/ux/error-surface';
	import { ollamaModelAvailable } from '$lib/ai/ollama';
	import { enterWorkspaceSurface } from '$lib/ux/workspace-motion';

	const steps = ['kind', 'provider', 'connect', 'model', 'test', 'confirm'] as const;

	const STEP_LABELS: Record<(typeof steps)[number], string> = {
		kind: 'Kind',
		provider: 'Provider',
		connect: 'Connect',
		model: 'Model',
		test: 'Test',
		confirm: 'Confirm'
	};
	const STEP_LABELS_PT: Record<(typeof steps)[number], string> = {
		kind: 'Tipo',
		provider: 'Provedor',
		connect: 'Conectar',
		model: 'Modelo',
		test: 'Teste',
		confirm: 'Confirmar'
	};

	const studioLang = getContext<StudioLangContext>(STUDIO_LANG_CONTEXT);
	const copy = $derived(studioCopy(studioLang.current));
	const s = $derived(copy.setup);
	const stepNames = $derived(studioLang.current === 'pt' ? STEP_LABELS_PT : STEP_LABELS);

	let stepPanel = $state<HTMLElement>();
	let previousStepIndex: number | undefined;
	let stepMotion: Animation | undefined;

	$effect(() => {
		const target = stepPanel;
		const current = stepIndex;
		if (!target) return;
		const previous = previousStepIndex;
		previousStepIndex = current;
		if (previous === undefined || previous === current) return;
		stepMotion?.cancel();
		stepMotion = enterWorkspaceSurface(target, current > previous ? 1 : -1);
		target.focus({ preventScroll: true });
		return () => stepMotion?.cancel();
	});

	let stepIndex = $state(0);
	let kind = $state<AiKind | null>(null);
	let provider = $state('');
	let apiKey = $state('');
	let baseUrl = $state('');
	let endpoint = $state(DEFAULT_ENDPOINTS.ollama);
	let binaryPath = $state('');
	let allowExternal = $state(false);
	let model = $state('');
	let testing = $state(false);
	let testSlow = $state(false);
	let testWait: ReturnType<typeof openWait> | null = null;
	let testButton = $state<HTMLButtonElement | null>(null);
	let testResult = $state<ConnectionTestResult | null>(null);
	const testError = $derived(
		testResult && !testResult.ok ? connectionErrorSurface(testResult, studioLang.current) : null
	);
	let existing = $state<AiConnection | null>(null);
	let changing = $state(false);
	/** Live models from Ollama `/api/tags` (via Intro proxy). */
	let ollamaModels = $state<string[]>([]);
	let ollamaModelsLoading = $state(false);
	let ollamaModelsError = $state<string | null>(null);
	/** Live models from Cursor CLI (`agent --list-models`). */
	let cliModels = $state<{ id: string; label: string }[]>([]);
	let cliModelsLoading = $state(false);
	let cliModelsError = $state<string | null>(null);
	let cliModelQuery = $state('');
	let cliModelSort = $state<CliModelSort>('cli');
	let cliModelPage = $state(0);

	const step = $derived(steps[stepIndex]);
	const confirmingManual = $derived(kind === 'manual' && step === 'confirm');
	const stepLabel = $derived(`${stepIndex + 1} / ${steps.length}`);

	const providers = $derived(kind && kind !== 'manual' ? PROVIDERS_BY_KIND[kind] : []);
	const missingKey = $derived(connectionMissingApiKey(existing));
	const showExistingGate = $derived(hasConfiguredConnection(existing) && !changing && !missingKey);
	const otherSuggestions = $derived(suggestedModelsFor(provider || null));
	const ollamaLiveSuggestions = $derived(
		ollamaModels.map((id) => ({
			id,
			label: id,
			note: 'Installed on this Ollama daemon'
		}))
	);
	const cliLiveSuggestions = $derived(
		cliModels.map((m) => ({
			id: m.id,
			label: m.label,
			note: 'From agent --list-models on this machine'
		}))
	);
	const cliModelView = $derived(
		prepareCliModelList(
			cliLiveSuggestions,
			cliModelQuery,
			cliModelSort,
			cliModelPage,
			CLI_MODEL_PAGE_SIZE
		)
	);
	const cliModelRangeLabel = $derived.by(() => {
		const { total, page, items } = cliModelView;
		if (total === 0) return '0 models';
		const start = page * CLI_MODEL_PAGE_SIZE + 1;
		const end = page * CLI_MODEL_PAGE_SIZE + items.length;
		return `${start}–${end} of ${total}`;
	});

	function resetCliModelBrowse() {
		cliModelQuery = '';
		cliModelSort = 'cli';
		cliModelPage = 0;
	}

	function onCliModelQueryInput(value: string) {
		cliModelQuery = value;
		cliModelPage = 0;
	}

	function onCliModelSortChange(value: string) {
		cliModelSort = (
			CLI_MODEL_SORT_OPTIONS.some((o) => o.id === value) ? value : 'cli'
		) as CliModelSort;
		cliModelPage = 0;
	}

	function aiSetupInProgress(): boolean {
		if (showExistingGate) return false;
		if (stepIndex === 0 && !kind) return false;
		return Boolean(kind);
	}

	onMount(() => {
		existing = loadConnection();
		if (connectionMissingApiKey(existing) && existing) {
			changing = true;
			kind = existing.kind;
			provider = existing.provider;
			model = existing.model ?? '';
			baseUrl = existing.baseUrl ?? '';
			endpoint = existing.endpoint ?? DEFAULT_ENDPOINTS.ollama;
			stepIndex = steps.indexOf('connect');
		} else if (!existing && new URLSearchParams(window.location.search).get('mode') === 'manual') {
			// Landing can preselect Manual, but only Enter studio saves anything.
			selectKind('manual');
		}
		const onBeforeUnload = (event: BeforeUnloadEvent) => {
			if (aiSetupInProgress() && !testResult?.ok && kind !== 'manual') {
				event.preventDefault();
				event.returnValue = '';
			}
		};
		window.addEventListener('beforeunload', onBeforeUnload);
		return () => window.removeEventListener('beforeunload', onBeforeUnload);
	});

	function selectKind(next: AiKind) {
		kind = next;
		provider = '';
		testResult = null;
		if (next === 'manual') {
			stepIndex = steps.indexOf('confirm');
			return;
		}
		stepIndex = steps.indexOf('provider');
	}

	function selectProvider(id: string) {
		provider = id;
		model = DEFAULT_MODELS[id] ?? '';
		if (id === 'ollama') endpoint = DEFAULT_ENDPOINTS.ollama;
		// Cursor / Claude Code send prompts off-machine — require allowExternal.
		if (id === 'cursor-cli' || id === 'claude-code') {
			allowExternal = true;
		}
		cliModels = [];
		cliModelsError = null;
		resetCliModelBrowse();
		testResult = null;
		stepIndex = steps.indexOf('connect');
	}

	function buildConnection(status: AiConnection['status']): AiConnection {
		if (kind === 'manual' || !kind) {
			return { kind: 'manual', provider: 'manual', status: 'manual' };
		}
		return {
			kind,
			provider,
			model: model.trim() || undefined,
			baseUrl: baseUrl.trim() || undefined,
			endpoint: kind === 'local' ? endpoint.trim() || undefined : undefined,
			binaryPath: kind === 'cli' ? binaryPath.trim() || undefined : undefined,
			allowExternal: kind === 'cli' ? allowExternal : undefined,
			apiKey: kind === 'api' ? apiKey : undefined,
			testedAt: status === 'ready' ? new Date().toISOString() : undefined,
			status
		};
	}

	async function runTest() {
		if (!kind || kind === 'manual') return;
		const retryingFailure = Boolean(testResult && !testResult.ok);
		testing = true;
		testResult = null;
		if (retryingFailure) {
			const button = testButton;
			queueMicrotask(() => button?.focus());
		}
		testWait?.finish();
		testWait = openWait((slow) => {
			testSlow = slow;
		});
		const signal = testWait.signal;
		try {
			const response = await fetch('/api/ai/test', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				signal,
				body: JSON.stringify(buildConnection('needs_setup'))
			});
			testResult = (await response.json()) as ConnectionTestResult;
		} catch (err) {
			if (!isAbortError(err)) {
				testResult = {
					ok: false,
					code: 'unreachable',
					message: 'Could not reach the Intro test endpoint.'
				};
			}
		} finally {
			testWait?.finish();
			testWait = null;
			testing = false;
		}
	}

	function cancelTest() {
		testWait?.cancel();
	}

	$effect(() => {
		const result = testResult;
		if (!result || result.ok) return;
		queueMicrotask(() => document.getElementById('ai-test-error')?.focus());
	});

	function goNextFromConnect() {
		testResult = null;
		stepIndex = steps.indexOf('model');
		if (provider === 'ollama') {
			void refreshOllamaModels();
		}
		if (provider === 'cursor-cli') {
			void refreshCliModels();
		}
	}

	async function refreshOllamaModels() {
		if (provider !== 'ollama') return;
		ollamaModelsLoading = true;
		ollamaModelsError = null;
		try {
			const ep = endpoint.trim() || DEFAULT_ENDPOINTS.ollama;
			const res = await fetch(`/api/ai/ollama-models?endpoint=${encodeURIComponent(ep)}`);
			const data = (await res.json()) as {
				ok?: boolean;
				models?: string[];
				message?: string;
			};
			if (!data.ok || !Array.isArray(data.models)) {
				ollamaModels = [];
				ollamaModelsError = data.message ?? 'Could not list Ollama models.';
				return;
			}
			ollamaModels = data.models;
			if (ollamaModels.length && model && !ollamaModelAvailable(ollamaModels, model)) {
				model = ollamaModels[0] ?? model;
			} else if (ollamaModels.length && !model.trim()) {
				model = ollamaModels[0] ?? '';
			}
		} catch {
			ollamaModels = [];
			ollamaModelsError = 'Could not reach Intro’s Ollama models endpoint.';
		} finally {
			ollamaModelsLoading = false;
		}
	}

	async function refreshCliModels() {
		if (provider !== 'cursor-cli') return;
		cliModelsLoading = true;
		cliModelsError = null;
		cliModelPage = 0;
		try {
			const params = new SvelteURLSearchParams({ provider: 'cursor-cli' });
			if (binaryPath.trim()) params.set('binaryPath', binaryPath.trim());
			const res = await fetch(`/api/ai/cli-models?${params}`);
			const data = (await res.json()) as {
				ok?: boolean;
				models?: { id: string; label: string }[];
				message?: string;
			};
			if (!data.ok || !Array.isArray(data.models)) {
				cliModels = [];
				cliModelsError = data.message ?? 'Could not list Cursor CLI models.';
				return;
			}
			cliModels = data.models;
			if (cliModels.length && model && !cliModels.some((m) => m.id === model)) {
				model = cliModels[0]?.id ?? model;
			} else if (cliModels.length && !model.trim()) {
				model = cliModels[0]?.id ?? '';
			}
		} catch {
			cliModels = [];
			cliModelsError = 'Could not reach Intro’s CLI models endpoint.';
		} finally {
			cliModelsLoading = false;
		}
	}

	function goNextFromModel() {
		testResult = null;
		stepIndex = steps.indexOf('test');
	}

	function enterStudio() {
		const existing = loadConnection();
		if (existing?.status === 'ready') {
			const reason = kind === 'manual' ? s.replaceManual : s.replaceConnection;
			if (!confirmInterrupt(reason)) return;
		}
		if (kind === 'manual') {
			saveConnection(buildConnection('manual'));
			void goto(resolve('/app'));
			return;
		}
		if (!testResult?.ok) return;
		saveConnection(buildConnection('ready'));
		void goto(resolve('/app'));
	}

	function back() {
		testResult = null;
		if (kind === 'manual' && step === 'confirm') {
			kind = null;
			stepIndex = 0;
			return;
		}
		if (stepIndex > 0) stepIndex -= 1;
	}
</script>

<svelte:head>
	<title>{s.title}</title>
</svelte:head>

<div class="studio-entry flex flex-1 flex-col gap-6">
	<div class="studio-entry-panel setup-panel flex flex-col gap-6 p-4 sm:p-8">
		{#if showExistingGate && existing}
			<div class="space-y-2">
				<p class="text-xs font-semibold uppercase tracking-[0.14em] text-accent">{s.settings}</p>
				<h1 class="font-display text-3xl font-semibold tracking-tight text-ink" data-notice-focus>
					{s.already}
				</h1>
				<p class="text-ink-muted leading-relaxed">{s.alreadyLead}</p>
			</div>
			<div class="status-note" data-tone="ok" role="status">
				<span class="status-note__label">{s.current}</span>
				{connectionLabel(existing)}
			</div>
			<div class="flex flex-wrap gap-3">
				<a href={resolve('/app')} class="btn-primary no-underline">{s.continueStudio}</a>
				<button type="button" class="btn-outline" onclick={() => (changing = true)}
					>{s.change}</button
				>
			</div>
		{:else}
			<div class="space-y-2">
				<p class="text-xs font-semibold uppercase tracking-[0.14em] text-accent">
					{s.setupEyebrow} · {stepLabel}
				</p>
				<h1 class="font-display text-3xl font-semibold tracking-tight text-ink" data-notice-focus>
					{confirmingManual ? s.manualTitle : s.connect}
				</h1>
				{#if !confirmingManual}
					<p class="text-ink-muted leading-relaxed">{s.connectLead}</p>
				{/if}
				{#if missingKey && existing}
					<div class="status-note" data-tone="fail" role="status">
						<span class="status-note__label">{s.sessionKey}</span>
						<span>
							{existing.provider} is still configured, but the API key is only kept for this browser tab
							session. Paste the key again to resume LLM generate.
						</span>
					</div>
				{/if}
			</div>

			<!-- progress -->
			<ol
				class="wizard-steps setup-steps"
				aria-label={studioLang.current === 'pt' ? 'Etapas de configuração' : 'Setup steps'}
			>
				{#each steps as s, i (s)}
					<li
						class="wizard-steps__item"
						aria-current={i === stepIndex ? 'step' : undefined}
						data-active={i === stepIndex}
						data-done={i < stepIndex}
						title={stepNames[s]}
					>
						<span class="wizard-steps__num">{i + 1}. {stepNames[s]}</span>
					</li>
				{/each}
			</ol>

			{#key step}
				<section bind:this={stepPanel} tabindex="-1" aria-label={stepNames[step]}>
					{#if step === 'kind'}
						<ul class="setup-choices m-0 grid list-none gap-3 p-0" role="list">
							{#each [{ id: 'api' as const, title: 'API', body: 'Gemini, OpenAI, or OpenRouter with your own key.' }, { id: 'local' as const, title: 'Local', body: 'Ollama (or compatible) on this machine.' }, { id: 'cli' as const, title: 'CLI', body: 'Provider CLI on desktop (Gemini, Cursor, Claude Code).' }, { id: 'manual' as const, title: 'Manual only', body: 'Skip the LLM for now. Import, edit, and use deterministic generate.' }] as option (option.id)}
								<li>
									<button
										type="button"
										class="setup-choice w-full p-4 text-left"
										onclick={() => selectKind(option.id)}
									>
										<span class="block text-lg font-semibold text-ink">{option.title}</span>
										<span class="mt-1 block text-sm text-ink-muted">{option.body}</span>
									</button>
								</li>
							{/each}
						</ul>
					{:else if step === 'provider'}
						<div class="flex flex-col">
							{#each providers as p (p.id)}
								<button
									type="button"
									class="list-row m3-state-layer border-0 border-b border-rule bg-transparent px-0 py-4 text-left hover:border-b-accent"
									onclick={() => selectProvider(p.id)}
								>
									<span class="font-display text-lg font-semibold text-ink">{p.label}</span>
									{#if p.desktopOnly}
										<span class="mt-1 block text-sm text-ink-muted"
											>Desktop shell required to test.</span
										>
									{/if}
								</button>
							{/each}
							<button type="button" class="btn-secondary self-start" onclick={back}
								>{copy.back}</button
							>
						</div>
					{:else if step === 'connect'}
						<div class="space-y-4">
							{#if kind === 'api'}
								<label class="block space-y-1.5">
									<span class="text-sm font-medium text-ink">API key</span>
									<input
										class="field-input"
										type="password"
										autocomplete="off"
										bind:value={apiKey}
									/>
								</label>
								<label class="block space-y-1.5">
									<span class="text-sm font-medium text-ink">Base URL (optional)</span>
									<input
										class="field-input"
										type="url"
										placeholder="Provider default"
										bind:value={baseUrl}
									/>
								</label>
							{:else if kind === 'local'}
								<label class="block space-y-1.5">
									<span class="text-sm font-medium text-ink">Endpoint</span>
									<input class="field-input" type="url" bind:value={endpoint} />
								</label>
							{:else if kind === 'cli'}
								<label class="block space-y-1.5">
									<span class="text-sm font-medium text-ink">Binary path (optional)</span>
									<input
										class="field-input"
										type="text"
										placeholder={provider === 'cursor-cli'
											? 'agent (or cursor-agent) on PATH'
											: 'Auto-detect on PATH'}
										bind:value={binaryPath}
									/>
								</label>
								<label class="flex items-start gap-3 text-sm text-ink">
									<input type="checkbox" class="mt-1" bind:checked={allowExternal} />
									<span>Allow prompts to leave this machine when the CLI requires it.</span>
								</label>
								{#if provider === 'cursor-cli'}
									<p class="text-sm text-ink-muted">
										Install Cursor CLI, run <code class="text-ink">agent login</code>, and use the
										desktop shell (<code class="text-ink">bun run tauri:dev</code> or
										<code class="text-ink">INTRO_DESKTOP=1</code>). Details:
										<code class="text-ink">docs/howto/cli-providers.md</code>.
									</p>
								{/if}
							{/if}
							<div class="flex flex-wrap gap-3">
								<button type="button" class="btn-secondary" onclick={back}>{copy.back}</button>
								<button type="button" class="btn-primary" onclick={goNextFromConnect}
									>{copy.continue}</button
								>
							</div>
						</div>
					{:else if step === 'model'}
						<div class="space-y-4">
							<label class="block space-y-1.5">
								<span class="text-sm font-medium text-ink">Model</span>
								<input class="field-input" type="text" bind:value={model} placeholder="model id" />
							</label>
							{#if provider === 'gemini'}
								<div class="space-y-2">
									<p class="text-sm text-ink-muted">
										Default matches Google AI Studio’s sample:
										<code class="text-ink">gemini-flash-latest</code>. Retired ids such as
										<code class="text-ink">gemini-2.0-flash</code> return model_not_found.
									</p>
									<ul class="divide-y divide-rule/70 border-y border-rule/70" role="list">
										{#each GEMINI_SUGGESTED_MODELS as suggestion (suggestion.id)}
											<li>
												<button
													type="button"
													class="w-full border-0 border-b-2 bg-transparent px-0 py-3 text-left {model ===
													suggestion.id
														? 'border-b-accent'
														: 'border-b-transparent hover:border-b-accent/50'}"
													onclick={() => (model = suggestion.id)}
													aria-pressed={model === suggestion.id}
												>
													<span class="block font-medium text-ink">{suggestion.label}</span>
													<span class="mt-0.5 block font-mono text-xs text-ink-muted"
														>{suggestion.id}</span
													>
													<span class="mt-1 block text-sm text-ink-muted">{suggestion.note}</span>
												</button>
											</li>
										{/each}
									</ul>
								</div>
							{:else if provider === 'ollama'}
								<div class="space-y-2">
									<div class="flex flex-wrap items-center justify-between gap-2">
										<p class="text-sm text-ink-muted">
											Installed models from your Ollama daemon (via <code class="text-ink"
												>/api/tags</code
											>).
										</p>
										<button
											type="button"
											class="btn-outline text-xs"
											disabled={ollamaModelsLoading}
											onclick={() => void refreshOllamaModels()}
										>
											{ollamaModelsLoading ? 'Refreshing…' : 'Refresh list'}
										</button>
									</div>
									{#if ollamaModelsError}
										<p class="status-note" data-tone="fail" role="status">
											<span class="status-note__label">Daemon</span>
											{ollamaModelsError} Showing suggested pulls below — or paste a model id after
											<code class="text-ink">ollama pull</code>.
										</p>
									{/if}
									{#if ollamaLiveSuggestions.length}
										<ul class="divide-y divide-rule/70 border-y border-rule/70" role="list">
											{#each ollamaLiveSuggestions as suggestion (suggestion.id)}
												<li>
													<button
														type="button"
														class="w-full border-0 border-b-2 bg-transparent px-0 py-3 text-left {model ===
														suggestion.id
															? 'border-b-accent'
															: 'border-b-transparent hover:border-b-accent/50'}"
														onclick={() => (model = suggestion.id)}
														aria-pressed={model === suggestion.id}
													>
														<span class="block font-medium text-ink">{suggestion.label}</span>
														<span class="mt-1 block text-sm text-ink-muted">{suggestion.note}</span>
													</button>
												</li>
											{/each}
										</ul>
									{:else if !ollamaModelsLoading && !ollamaModelsError}
										<p class="text-sm text-ink-muted">
											No models installed yet. Pull one, then refresh — or pick a suggestion:
										</p>
									{/if}
									{#if !ollamaLiveSuggestions.length || ollamaModelsError}
										<ul class="divide-y divide-rule/70 border-y border-rule/70" role="list">
											{#each otherSuggestions as suggestion (suggestion.id)}
												<li>
													<button
														type="button"
														class="w-full border-0 border-b-2 bg-transparent px-0 py-3 text-left {model ===
														suggestion.id
															? 'border-b-accent'
															: 'border-b-transparent hover:border-b-accent/50'}"
														onclick={() => (model = suggestion.id)}
														aria-pressed={model === suggestion.id}
													>
														<span class="block font-medium text-ink">{suggestion.label}</span>
														<span class="mt-0.5 block font-mono text-xs text-ink-muted"
															>{suggestion.id}</span
														>
														<span class="mt-1 block text-sm text-ink-muted">{suggestion.note}</span>
													</button>
												</li>
											{/each}
										</ul>
									{/if}
								</div>
							{:else if provider === 'cursor-cli'}
								<div class="space-y-2">
									<div class="flex flex-wrap items-center justify-between gap-2">
										<p class="text-sm text-ink-muted">
											Models from your Cursor account via <code class="text-ink"
												>agent --list-models</code
											>. Leave blank to use the CLI default.
										</p>
										<button
											type="button"
											class="btn-outline text-xs"
											disabled={cliModelsLoading}
											onclick={() => void refreshCliModels()}
										>
											{cliModelsLoading ? 'Refreshing…' : 'Refresh list'}
										</button>
									</div>
									{#if cliModelsError}
										<p class="status-note" data-tone="fail" role="status">
											<span class="status-note__label">CLI</span>
											{cliModelsError} Showing suggested ids below — or paste any id from
											<code class="text-ink">agent --list-models</code>.
										</p>
									{/if}
									{#if cliLiveSuggestions.length}
										<div class="flex flex-col gap-2 sm:flex-row sm:items-end">
											<label class="block min-w-0 flex-1 space-y-1.5">
												<span class="text-sm font-medium text-ink">Search</span>
												<input
													class="field-input"
													type="search"
													placeholder="Filter by name or id…"
													value={cliModelQuery}
													oninput={(e) => onCliModelQueryInput(e.currentTarget.value)}
												/>
											</label>
											<label class="block w-full space-y-1.5 sm:w-48">
												<span class="text-sm font-medium text-ink">Order</span>
												<select
													class="field-input"
													value={cliModelSort}
													onchange={(e) => onCliModelSortChange(e.currentTarget.value)}
												>
													{#each CLI_MODEL_SORT_OPTIONS as option (option.id)}
														<option value={option.id}>{option.label}</option>
													{/each}
												</select>
											</label>
										</div>
										<div
											class="flex flex-wrap items-center justify-between gap-2 text-sm text-ink-muted"
										>
											<span>{cliModelRangeLabel}</span>
											{#if cliModelView.pageCount > 1}
												<div class="flex items-center gap-2">
													<button
														type="button"
														class="btn-outline text-xs"
														disabled={cliModelView.page <= 0}
														onclick={() => (cliModelPage = Math.max(0, cliModelView.page - 1))}
													>
														Previous
													</button>
													<span class="tabular-nums"
														>{cliModelView.page + 1} / {cliModelView.pageCount}</span
													>
													<button
														type="button"
														class="btn-outline text-xs"
														disabled={cliModelView.page >= cliModelView.pageCount - 1}
														onclick={() =>
															(cliModelPage = Math.min(
																cliModelView.pageCount - 1,
																cliModelView.page + 1
															))}
													>
														Next
													</button>
												</div>
											{/if}
										</div>
										{#if cliModelView.items.length}
											<ul
												class="max-h-80 divide-y divide-rule/70 overflow-y-auto border-y border-rule/70"
												role="list"
											>
												{#each cliModelView.items as suggestion (suggestion.id)}
													<li>
														<button
															type="button"
															class="w-full border-0 border-b-2 bg-transparent px-0 py-3 text-left {model ===
															suggestion.id
																? 'border-b-accent'
																: 'border-b-transparent hover:border-b-accent/50'}"
															onclick={() => (model = suggestion.id)}
															aria-pressed={model === suggestion.id}
														>
															<span class="block font-medium text-ink">{suggestion.label}</span>
															<span class="mt-0.5 block font-mono text-xs text-ink-muted"
																>{suggestion.id}</span
															>
															<span class="mt-1 block text-sm text-ink-muted"
																>{suggestion.note}</span
															>
														</button>
													</li>
												{/each}
											</ul>
										{:else}
											<p class="text-sm text-ink-muted">
												No models match “{cliModelQuery.trim()}”. Clear the search or paste an id
												above.
											</p>
										{/if}
									{:else if !cliModelsLoading && !cliModelsError}
										<p class="text-sm text-ink-muted">
											No models returned yet. Sign in with
											<code class="text-ink">agent login</code>, then refresh — or pick a
											suggestion:
										</p>
									{/if}
									{#if !cliLiveSuggestions.length || cliModelsError}
										<ul class="divide-y divide-rule/70 border-y border-rule/70" role="list">
											{#each otherSuggestions as suggestion (suggestion.id)}
												<li>
													<button
														type="button"
														class="w-full border-0 border-b-2 bg-transparent px-0 py-3 text-left {model ===
														suggestion.id
															? 'border-b-accent'
															: 'border-b-transparent hover:border-b-accent/50'}"
														onclick={() => (model = suggestion.id)}
														aria-pressed={model === suggestion.id}
													>
														<span class="block font-medium text-ink">{suggestion.label}</span>
														<span class="mt-0.5 block font-mono text-xs text-ink-muted"
															>{suggestion.id}</span
														>
														<span class="mt-1 block text-sm text-ink-muted">{suggestion.note}</span>
													</button>
												</li>
											{/each}
										</ul>
									{/if}
								</div>
							{:else if otherSuggestions.length}
								<div class="space-y-2">
									<p class="text-sm text-ink-muted">
										Pick a suggested id or paste any model your key can access.
									</p>
									<ul class="divide-y divide-rule/70 border-y border-rule/70" role="list">
										{#each otherSuggestions as suggestion (suggestion.id)}
											<li>
												<button
													type="button"
													class="w-full border-0 border-b-2 bg-transparent px-0 py-3 text-left {model ===
													suggestion.id
														? 'border-b-accent'
														: 'border-b-transparent hover:border-b-accent/50'}"
													onclick={() => (model = suggestion.id)}
													aria-pressed={model === suggestion.id}
												>
													<span class="block font-medium text-ink">{suggestion.label}</span>
													<span class="mt-0.5 block font-mono text-xs text-ink-muted"
														>{suggestion.id}</span
													>
													<span class="mt-1 block text-sm text-ink-muted">{suggestion.note}</span>
												</button>
											</li>
										{/each}
									</ul>
								</div>
							{/if}
							<div class="flex flex-wrap gap-3">
								<button type="button" class="btn-secondary" onclick={back}>{copy.back}</button>
								<button type="button" class="btn-primary" onclick={goNextFromModel}
									>{copy.continue}</button
								>
							</div>
						</div>
					{:else if step === 'test'}
						<div class="space-y-4" aria-busy={testing}>
							<p class="text-sm text-ink-muted">
								We send a tiny JSON ping through your provider. Confirm stays locked until the test
								passes.
							</p>
							{#if testing}
								<BusyBar label={s.testing} />
							{/if}
							<div class="flex flex-wrap gap-3">
								<button type="button" class="btn-secondary" onclick={back}>{copy.back}</button>
								<button
									type="button"
									class={testResult?.ok ? 'btn-secondary' : 'btn-primary'}
									onclick={runTest}
									disabled={testing}
									bind:this={testButton}
								>
									{testing ? s.testing : testResult ? s.retest : s.runTest}
								</button>
								{#if testing && testSlow}
									<button type="button" class="btn-outline" onclick={cancelTest}
										>{copy.cancel}</button
									>
								{/if}
								<button
									type="button"
									class={testResult?.ok ? 'btn-primary' : 'btn-secondary'}
									disabled={!testResult?.ok}
									onclick={() => (stepIndex = steps.indexOf('confirm'))}
								>
									{copy.continue}
								</button>
							</div>
							{#if testResult?.ok}
								<div class="status-note" data-tone="ok" role="status">
									<span class="status-note__label">{s.connected}</span>
									<span
										>Reached <strong>{testResult.model}</strong> in {testResult.latencyMs}ms.</span
									>
								</div>
							{:else if testError}
								<ErrorCard
									id="ai-test-error"
									title={testError.title}
									summary={testError.summary}
									steps={testError.steps}
									details={testError.details}
									nextStepsLabel={copy.errorSurface.nextSteps}
									retryLabel={testing ? s.testing : s.retest}
									retryDisabled={testing}
									showDetailsLabel={copy.errorSurface.showDetails}
									hideDetailsLabel={copy.errorSurface.hideDetails}
									copyDetailsLabel={copy.errorSurface.copyDetails}
									copiedLabel={copy.errorSurface.copied}
									onRetry={runTest}
								/>
							{/if}
						</div>
					{:else if step === 'confirm'}
						<div class="space-y-4">
							{#if kind === 'manual'}
								<p class="text-ink-muted">
									{s.manualConfirm}
								</p>
							{:else}
								<p class="text-ink-muted">
									Save <strong>{provider}</strong>
									{#if model}
										· <strong>{model}</strong>
									{/if}
									and open the studio.
								</p>
							{/if}
							<div class="flex flex-wrap gap-3">
								<button type="button" class="btn-secondary" onclick={back}>{copy.back}</button>
								<button
									type="button"
									class="btn-primary"
									disabled={kind !== 'manual' && !testResult?.ok}
									onclick={enterStudio}
								>
									{s.enter}
								</button>
							</div>
						</div>
					{/if}
				</section>
			{/key}
		{/if}
	</div>
</div>

<style>
	.setup-panel {
		width: min(100%, 53rem);
	}

	.setup-steps {
		gap: 0.35rem;
	}

	.setup-steps .wizard-steps__item {
		padding: 0.45rem 0.65rem;
		border: 1px solid var(--rule);
		border-radius: var(--md-sys-shape-corner-full);
	}

	.setup-steps .wizard-steps__item[data-active='true'] {
		border-color: var(--accent);
		background: var(--accent-soft);
	}

	.setup-choice {
		height: 100%;
		min-height: 5.75rem;
		background: var(--canvas-muted);
		border: 1px solid var(--rule);
		border-radius: var(--md-sys-shape-corner-medium);
	}

	.setup-choice:hover {
		background: var(--accent-soft);
		border-color: var(--accent);
	}

	@media (min-width: 640px) {
		.setup-choices {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
</style>
