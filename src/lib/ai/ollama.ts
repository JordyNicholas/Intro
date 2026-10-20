import type { CompleteJsonInput, LlmMessage, LlmProvider } from '$lib/domain/ai-connection';
import { DEFAULT_ENDPOINTS } from '$lib/domain/ai-connection';
import { extractJson, mapHttpError, withTimeout } from './json-response';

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
	const base = (options.endpoint?.replace(/\/$/, '') || DEFAULT_ENDPOINTS.ollama).replace(
		/\/$/,
		''
	);

	return {
		id: 'ollama',
		async completeJson<T>(input: CompleteJsonInput): Promise<T> {
			const timeoutMs = input.timeoutMs ?? options.timeoutMs ?? 60_000;
			const schemaHint = [
				'Return JSON only that matches this JSON Schema:',
				JSON.stringify(input.schema)
			].join('\n');

			const messages = [...toChatMessages(input.messages), { role: 'user', content: schemaHint }];

			return withTimeout(
				timeoutMs,
				async (signal) => {
					let response: Response;
					try {
						response = await fetch(`${base}/api/chat`, {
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
						});
					} catch (error) {
						if (error instanceof Error && error.name === 'AbortError') throw error;
						throw Object.assign(
							new Error(
								`Ollama unreachable at ${base}. Is the daemon running? ${
									error instanceof Error ? error.message : ''
								}`.trim()
							),
							{ code: 'unreachable' }
						);
					}

					if (!response.ok) {
						const body = await response.text();
						if (response.status === 404) {
							throw Object.assign(
								new Error(
									`Ollama model not found: ${options.model}. Pull it first (ollama pull ${options.model}).`
								),
								{ code: 'model_not_found' }
							);
						}
						throw mapHttpError(response.status, body, 'Ollama');
					}

					const payload = (await response.json()) as {
						message?: { content?: string };
						error?: string;
					};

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
						throw Object.assign(new Error(`Ollama error: ${payload.error}`), {
							code: 'unreachable'
						});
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
	const base = endpoint.replace(/\/$/, '') || DEFAULT_ENDPOINTS.ollama;
	return withTimeout(timeoutMs, async (signal) => {
		let response: Response;
		try {
			response = await fetch(`${base}/api/tags`, { signal });
		} catch (error) {
			if (error instanceof Error && error.name === 'AbortError') throw error;
			throw Object.assign(
				new Error(`Ollama not reachable at ${base}. Start the daemon or fix the endpoint.`),
				{ code: 'unreachable' }
			);
		}
		if (!response.ok) {
			throw Object.assign(new Error(`Ollama /api/tags failed (${response.status}).`), {
				code: 'unreachable'
			});
		}
		const payload = (await response.json()) as {
			models?: { name?: string; model?: string }[];
		};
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
