import type { CompleteJsonInput, LlmProvider } from '$lib/domain/ai-connection';
import { geminiModelNotFoundMessage, normalizeGeminiModelId } from './gemini-model';

type GeminiOptions = {
	apiKey: string;
	model: string;
	baseUrl?: string;
	timeoutMs?: number;
};

function extractJson(text: string): unknown {
	const trimmed = text.trim();
	const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
	const candidate = fenced?.[1]?.trim() ?? trimmed;
	const start = candidate.indexOf('{');
	const end = candidate.lastIndexOf('}');
	if (start === -1 || end === -1 || end < start) {
		throw new Error('Model response did not contain JSON.');
	}
	return JSON.parse(candidate.slice(start, end + 1));
}

export function createGeminiProvider(options: GeminiOptions): LlmProvider {
	const base = (options.baseUrl?.replace(/\/$/, '') ||
		'https://generativelanguage.googleapis.com/v1beta').replace(/\/$/, '');
	const model = normalizeGeminiModelId(options.model);

	return {
		id: 'gemini',
		async completeJson<T>(input: CompleteJsonInput): Promise<T> {
			const timeoutMs = input.timeoutMs ?? options.timeoutMs ?? 30_000;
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
			const controller = new AbortController();
			const timer = setTimeout(() => controller.abort(), timeoutMs);

			try {
				const response = await fetch(url, {
					method: 'POST',
					headers: {
						'Content-Type': 'application/json',
						'X-goog-api-key': options.apiKey
					},
					signal: controller.signal,
					body: JSON.stringify({
						contents: [{ role: 'user', parts: [{ text: prompt }] }],
						generationConfig: {
							temperature: 0,
							responseMimeType: 'application/json'
						}
					})
				});

				if (!response.ok) {
					const body = await response.text();
					if (response.status === 401 || response.status === 403) {
						throw Object.assign(new Error('Unauthorized — check your API key.'), {
							code: 'unauthorized'
						});
					}
					if (response.status === 404) {
						throw Object.assign(new Error(geminiModelNotFoundMessage(model)), {
							code: 'model_not_found'
						});
					}
					throw Object.assign(
						new Error(`Gemini request failed (${response.status}): ${body.slice(0, 200)}`),
						{ code: 'unreachable' }
					);
				}

				const payload = (await response.json()) as {
					candidates?: { content?: { parts?: { text?: string }[] } }[];
				};
				const text =
					payload.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
				if (!text.trim()) {
					throw Object.assign(new Error('Gemini returned an empty response.'), {
						code: 'invalid_json'
					});
				}
				return extractJson(text) as T;
			} catch (error) {
				if (error instanceof Error && error.name === 'AbortError') {
					throw Object.assign(new Error(`Timed out after ${timeoutMs}ms.`), {
						code: 'timeout'
					});
				}
				throw error;
			} finally {
				clearTimeout(timer);
			}
		}
	};
}
