import type { CompleteJsonInput, LlmProvider } from '$lib/domain/ai-connection';
import { geminiModelNotFoundMessage, normalizeGeminiModelId } from './gemini-model';
import { extractJson, mapHttpError, withTimeout } from './json-response';
import { fetchProvider, providerBase, readProviderJson } from './provider-http';

type GeminiOptions = {
	apiKey: string;
	model: string;
	baseUrl?: string;
	timeoutMs?: number;
};

export function createGeminiProvider(options: GeminiOptions): LlmProvider {
	const model = normalizeGeminiModelId(options.model);

	const defaultTimeoutMs = options.timeoutMs ?? 30_000;
	return {
		id: 'gemini',
		defaultTimeoutMs,
		async completeJson<T>(input: CompleteJsonInput): Promise<T> {
			const base = providerBase(
				options.baseUrl,
				'https://generativelanguage.googleapis.com/v1beta',
				options.apiKey
			);
			const timeoutMs = input.timeoutMs ?? defaultTimeoutMs;
			const system = input.messages
				.filter((m) => m.role === 'system')
				.map((m) => m.content)
				.join('\n\n');
			const userBits = input.messages
				.filter((m) => m.role !== 'system')
				.map((m) => `${m.role}: ${m.content}`)
				.join('\n\n');

			const prompt = [
				system,
				userBits,
				'Return JSON only that matches this JSON Schema:',
				JSON.stringify(input.schema)
			]
				.filter(Boolean)
				.join('\n\n');

			// Match Google AI Studio’s sample: path + X-goog-api-key (not ?key=).
			const url = `${base}/models/${encodeURIComponent(model)}:generateContent`;

			return withTimeout(
				timeoutMs,
				async (signal) => {
					const response = await fetchProvider(
						url,
						{
							method: 'POST',
							headers: {
								'Content-Type': 'application/json',
								'X-goog-api-key': options.apiKey
							},
							signal,
							body: JSON.stringify({
								contents: [{ role: 'user', parts: [{ text: prompt }] }],
								generationConfig: {
									temperature: 0,
									responseMimeType: 'application/json'
								}
							})
						},
						'Gemini'
					);

					if (!response.ok) {
						if (response.status === 404) {
							throw Object.assign(new Error(geminiModelNotFoundMessage(model)), {
								code: 'model_not_found'
							});
						}
						throw mapHttpError(response.status, 'Gemini');
					}

					const payload = await readProviderJson<{
						candidates?: { content?: { parts?: { text?: string }[] } }[];
					}>(response, 'Gemini');
					const text =
						payload.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
					if (!text.trim()) {
						throw Object.assign(new Error('Gemini returned an empty response.'), {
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
