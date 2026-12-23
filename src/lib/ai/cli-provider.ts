import type { CompleteJsonInput, LlmProvider } from '$lib/domain/ai-connection';
import { invokeCliComplete } from './cli-spawn';
import { extractJson, withTimeout } from './json-response';

export type CliProviderOptions = {
	id: string;
	binaryPath?: string;
	model?: string;
	allowExternal?: boolean;
	timeoutMs?: number;
	/** Injected runner — default spawns via `invokeCliComplete` (same as `/api/ai/cli-complete`). */
	invoke?: (payload: {
		binaryPath?: string;
		model?: string;
		prompt: string;
		timeoutMs: number;
	}) => Promise<string>;
};

/**
 * Build a headless CLI prompt that asks for a JSON object.
 * Avoids “JSON Schema:” framing — some models (Cursor ask mode) reply with
 * `{error:"missing_payload"}` when they think schema-constrained output was
 * requested without data.
 */
export function buildCliJsonPrompt(input: CompleteJsonInput): string {
	const body = input.messages
		.map((m) => m.content.trim())
		.filter(Boolean)
		.join('\n\n');
	const example = exampleJsonFromSchema(input.schema);
	const lines = [
		body,
		example
			? `Respond with a single JSON object only. Use this exact shape (fill values as required):\n${JSON.stringify(example)}`
			: 'Respond with a single JSON object only.',
		'No markdown fences. No commentary before or after the JSON.'
	];
	return lines.filter(Boolean).join('\n\n');
}

/** Best-effort example object from a small JSON Schema (enough for connection pings). */
export function exampleJsonFromSchema(
	schema: Record<string, unknown>
): Record<string, unknown> | null {
	if (!schema || typeof schema !== 'object') return null;
	const props = schema.properties;
	if (!props || typeof props !== 'object') return null;
	const required = Array.isArray(schema.required)
		? schema.required.filter((k): k is string => typeof k === 'string')
		: Object.keys(props as object);
	const out: Record<string, unknown> = {};
	for (const key of required) {
		const def = (props as Record<string, unknown>)[key];
		if (!def || typeof def !== 'object') {
			out[key] = null;
			continue;
		}
		const type = (def as { type?: string }).type;
		if (type === 'boolean') out[key] = true;
		else if (type === 'number' || type === 'integer') out[key] = 0;
		else if (type === 'string') out[key] = '';
		else if (type === 'array') out[key] = [];
		else if (type === 'object') out[key] = {};
		else out[key] = null;
	}
	return Object.keys(out).length ? out : null;
}

/**
 * CLI-backed LlmProvider. Only usable when the desktop shell allows process spawn.
 * Default invoke runs in-process (server /api/ai/test, generate) — not a relative browser fetch.
 */
export function createCliProvider(options: CliProviderOptions): LlmProvider {
	const defaultTimeoutMs = options.timeoutMs ?? 60_000;
	return {
		id: options.id,
		defaultTimeoutMs,
		async completeJson<T>(input: CompleteJsonInput): Promise<T> {
			if (
				!options.allowExternal &&
				(options.id.includes('cursor') || options.id === 'claude-code')
			) {
				throw Object.assign(
					new Error('This CLI requires allowExternal when prompts leave the machine.'),
					{ code: 'external_blocked' }
				);
			}
			const timeoutMs = input.timeoutMs ?? defaultTimeoutMs;
			const prompt = buildCliJsonPrompt(input);

			const invoke =
				options.invoke ??
				(async (payload) =>
					invokeCliComplete({
						provider: options.id,
						binaryPath: payload.binaryPath,
						model: payload.model,
						prompt: payload.prompt,
						timeoutMs: payload.timeoutMs
					}));

			return withTimeout(
				timeoutMs,
				async () => {
					const text = await invoke({
						binaryPath: options.binaryPath,
						model: options.model,
						prompt,
						timeoutMs
					});
					return extractJson(text) as T;
				},
				input.signal
			);
		}
	};
}
