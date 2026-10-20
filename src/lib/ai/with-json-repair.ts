import type { CompleteJsonInput, LlmProvider } from '$lib/domain/ai-connection';

function isRepairableJson(error: unknown): error is Error & { code?: string; rawText?: string } {
	if (!(error instanceof Error)) return false;
	const code = (error as Error & { code?: string }).code;
	return code === 'schema_invalid' || code === 'invalid_json';
}

/**
 * One repair retry when the first `completeJson` fails to parse as JSON.
 * Wraps any provider so callers get a second chance without per-adapter duplication.
 * Skipped when the caller already owns a single repair (`skipRepair`).
 */
export function withJsonRepair(provider: LlmProvider): LlmProvider {
	return {
		id: provider.id,
		async completeJson<T>(input: CompleteJsonInput): Promise<T> {
			try {
				return await provider.completeJson<T>(input);
			} catch (error) {
				if (input.skipRepair || !isRepairableJson(error)) throw error;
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
