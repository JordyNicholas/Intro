import type { CompleteJsonInput, LlmProvider } from '$lib/domain/ai-connection';

function isInvalidJson(error: unknown): error is Error & { code?: string; rawText?: string } {
	return error instanceof Error && (error as Error & { code?: string }).code === 'invalid_json';
}

/**
 * One repair retry when the first `completeJson` fails with `invalid_json`.
 * Wraps any provider so callers get a second chance without per-adapter duplication.
 */
export function withJsonRepair(provider: LlmProvider): LlmProvider {
	return {
		id: provider.id,
		async completeJson<T>(input: CompleteJsonInput): Promise<T> {
			try {
				return await provider.completeJson<T>(input);
			} catch (error) {
				if (!isInvalidJson(error)) throw error;
				const raw = error.rawText?.trim();
				const repairUser = [
					'Your previous response was not valid JSON.',
					raw ? `Previous response (fix):\n${raw.slice(0, 2_000)}` : null,
					'Return JSON only that matches the schema. No markdown fences, no commentary.'
				]
					.filter(Boolean)
					.join('\n\n');

				return provider.completeJson<T>({
					...input,
					messages: [...input.messages, { role: 'user', content: repairUser }]
				});
			}
		}
	};
}
