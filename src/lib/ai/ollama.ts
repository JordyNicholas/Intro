import type { CompleteJsonInput, LlmMessage, LlmProvider } from '$lib/domain/ai-connection';
import { DEFAULT_ENDPOINTS } from '$lib/domain/ai-connection';
import { extractJson, mapHttpError, withTimeout } from './json-response';
import { fetchProvider, providerBase, readProviderJson } from './provider-http';

export type OllamaOptions = {
	model: string;
	/** Default http://127.0.0.1:11434 */
	endpoint?: string;
	timeoutMs?: number;
};

function toChatMessages(messages: LlmMessage[]): { role: string; content: string }[] {
	return messages.map((m) => ({ role: m.role, content: m.content }));
}

/**
 * Ollama local daemon adapter (`/api/chat` with `format: "json"`).
 * Reachability can be probed via `listOllamaModels`.
 */
export function createOllamaProvider(options: OllamaOptions): LlmProvider {
	const defaultTimeoutMs = options.timeoutMs ?? 60_000;
	return {
		id: 'ollama',
		defaultTimeoutMs,
		async completeJson<T>(input: CompleteJsonInput): Promise<T> {
			const base = providerBase(options.endpoint, DEFAULT_ENDPOINTS.ollama);
			const timeoutMs = input.timeoutMs ?? defaultTimeoutMs;
			const schemaHint = [
				'Return JSON only that matches this JSON Schema:',
				JSON.stringify(input.schema)
			].join('\n');

			const messages = [...toChatMessages(input.messages), { role: 'user', content: schemaHint }];

			return withTimeout(
				timeoutMs,
				async (signal) => {
					const response = await fetchProvider(
						`${base}/api/chat`,
						{
							method: 'POST',
							headers: { 'Content-Type': 'application/json' },
							signal,
							body: JSON.stringify({
								model: options.model,
								messages,
								stream: false,
								format: 'json',
								options: { temperature: 0 }
							})
						},
						'Ollama'
					);

					if (!response.ok) {
						if (response.status === 404) {
							throw Object.assign(
								new Error(
									`Ollama model not found: ${options.model}. Pull it first (ollama pull ${options.model}).`
								),
								{ code: 'model_not_found' }
							);
						}
						throw mapHttpError(response.status, 'Ollama');
					}

					const payload = await readProviderJson<{
						message?: { content?: string };
						error?: string;
					}>(response, 'Ollama');

					if (payload.error) {
						const err = payload.error.toLowerCase();
						if (err.includes('not found') || err.includes('pull')) {
							throw Object.assign(
								new Error(
									`Ollama model not found: ${options.model}. Pull it first (ollama pull ${options.model}).`
								),
								{ code: 'model_not_found' }
							);
						}
						throw Object.assign(
							new Error('Ollama returned an error. Check the daemon and model settings.'),
							{
								code: 'unreachable'
							}
						);
					}

					const text = payload.message?.content ?? '';
					if (!text.trim()) {
						throw Object.assign(new Error('Ollama returned an empty response.'), {
							code: 'schema_invalid'
						});
					}
					return extractJson(text) as T;
				},
				input.signal
			);
		}
	};
}

/** Probe Ollama `/api/tags` — used by connection test before the JSON ping. */
export async function listOllamaModels(
	endpoint: string,
	timeoutMs = 10_000
): Promise<{ names: string[] }> {
	const base = providerBase(endpoint, DEFAULT_ENDPOINTS.ollama);
	return withTimeout(timeoutMs, async (signal) => {
		const response = await fetchProvider(`${base}/api/tags`, { signal }, 'Ollama');
		if (!response.ok) {
			throw Object.assign(new Error(`Ollama /api/tags failed (${response.status}).`), {
				code: 'unreachable'
			});
		}
		const payload = await readProviderJson<{
			models?: { name?: string; model?: string }[];
		}>(response, 'Ollama');
		const names = (payload.models ?? []).map((m) => m.name ?? m.model ?? '').filter(Boolean);
		return { names };
	});
}

export function ollamaModelAvailable(names: string[], model: string): boolean {
	const want = model.trim().toLowerCase();
	if (!want) return false;
	return names.some((n) => {
		const id = n.toLowerCase();
		return id === want || id.startsWith(`${want}:`) || want.startsWith(`${id}:`);
	});
}
