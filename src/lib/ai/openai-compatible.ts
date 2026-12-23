import type { CompleteJsonInput, LlmMessage, LlmProvider } from '$lib/domain/ai-connection';
import { extractJson, mapHttpError, withTimeout } from './json-response';
import { fetchProvider, providerBase, readProviderJson } from './provider-http';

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
	const label = options.id === 'openrouter' ? 'OpenRouter' : 'OpenAI';

	const defaultTimeoutMs = options.timeoutMs ?? 30_000;
	return {
		id: options.id,
		defaultTimeoutMs,
		async completeJson<T>(input: CompleteJsonInput): Promise<T> {
			const base = providerBase(options.baseUrl, DEFAULT_BASE[options.id], options.apiKey);
			const timeoutMs = input.timeoutMs ?? defaultTimeoutMs;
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
					const response = await fetchProvider(
						`${base}/chat/completions`,
						{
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
						},
						label
					);

					if (!response.ok) {
						throw mapHttpError(response.status, label);
					}

					const payload = await readProviderJson<{
						choices?: { message?: { content?: string | null } }[];
						error?: { message?: string; code?: string };
					}>(response, label);

					const text = payload.choices?.[0]?.message?.content ?? '';
					if (!text.trim()) {
						throw Object.assign(new Error(`${label} returned an empty response.`), {
							code: 'schema_invalid'
						});
					}
					return extractJson(text, options.apiKey) as T;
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
