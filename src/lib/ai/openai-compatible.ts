import type { CompleteJsonInput, LlmMessage, LlmProvider } from '$lib/domain/ai-connection';
import { extractJson, mapHttpError, withTimeout } from './json-response';

export type OpenAiCompatibleOptions = {
	id: 'openai' | 'openrouter';
	apiKey: string;
	model: string;
	/** Override; empty = provider default */
	baseUrl?: string;
	timeoutMs?: number;
	/** Extra headers (e.g. OpenRouter Referer) */
	headers?: Record<string, string>;
};

const DEFAULT_BASE: Record<'openai' | 'openrouter', string> = {
	openai: 'https://api.openai.com/v1',
	openrouter: 'https://openrouter.ai/api/v1'
};

function toChatMessages(messages: LlmMessage[]): { role: string; content: string }[] {
	return messages.map((m) => ({ role: m.role, content: m.content }));
}

/**
 * OpenAI Chat Completions–compatible `completeJson` (OpenAI + OpenRouter).
 * Asks for JSON via `response_format: json_object` and embeds the schema in the prompt.
 */
export function createOpenAiCompatibleProvider(options: OpenAiCompatibleOptions): LlmProvider {
	const base = (options.baseUrl?.replace(/\/$/, '') || DEFAULT_BASE[options.id]).replace(/\/$/, '');
	const label = options.id === 'openrouter' ? 'OpenRouter' : 'OpenAI';

	return {
		id: options.id,
		async completeJson<T>(input: CompleteJsonInput): Promise<T> {
			const timeoutMs = input.timeoutMs ?? options.timeoutMs ?? 30_000;
			const schemaHint = [
				'Return JSON only that matches this JSON Schema:',
				JSON.stringify(input.schema)
			].join('\n');

			const messages = [...toChatMessages(input.messages), { role: 'user', content: schemaHint }];

			const headers: Record<string, string> = {
				'Content-Type': 'application/json',
				Authorization: `Bearer ${options.apiKey}`,
				...options.headers
			};

			return withTimeout(
				timeoutMs,
				async (signal) => {
					let response: Response;
					try {
						response = await fetch(`${base}/chat/completions`, {
							method: 'POST',
							headers,
							signal,
							body: JSON.stringify({
								model: options.model,
								messages,
								temperature: 0,
								// Luna defaults to reasoning, which rejects a custom temperature.
								...(options.id === 'openai' &&
								base === DEFAULT_BASE.openai &&
								options.model === 'gpt-6-luna'
									? { reasoning_effort: 'none' }
									: {}),
								response_format: { type: 'json_object' }
							})
						});
					} catch (error) {
						if (error instanceof Error && error.name === 'AbortError') throw error;
						throw Object.assign(
							new Error(
								`${label} unreachable: ${error instanceof Error ? error.message : 'network error'}`
							),
							{ code: 'unreachable' }
						);
					}

					if (!response.ok) {
						const body = await response.text();
						throw mapHttpError(response.status, body, label);
					}

					const payload = (await response.json()) as {
						choices?: { message?: { content?: string | null } }[];
						error?: { message?: string; code?: string };
					};

					const text = payload.choices?.[0]?.message?.content ?? '';
					if (!text.trim()) {
						throw Object.assign(new Error(`${label} returned an empty response.`), {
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

export function createOpenAiProvider(options: Omit<OpenAiCompatibleOptions, 'id'>): LlmProvider {
	return createOpenAiCompatibleProvider({ ...options, id: 'openai' });
}

export function createOpenRouterProvider(
	options: Omit<OpenAiCompatibleOptions, 'id'>
): LlmProvider {
	return createOpenAiCompatibleProvider({
		...options,
		id: 'openrouter',
		headers: {
			'HTTP-Referer': 'https://intro.app',
			'X-Title': 'Intro',
			...options.headers
		}
	});
}
