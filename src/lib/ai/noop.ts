import type { CompleteJsonInput, LlmProvider } from '$lib/domain/ai-connection';

/** Deterministic provider for tests and offline demos. */
export function createNoopProvider(): LlmProvider {
	return {
		id: 'noop',
		async completeJson<T>(input: CompleteJsonInput): Promise<T> {
			const schema = input.schema;
			if (schema && typeof schema === 'object' && 'properties' in schema) {
				const props = (schema as { properties?: Record<string, unknown> }).properties ?? {};
				if ('ok' in props) {
					return { ok: true } as T;
				}
			}
			return {} as T;
		}
	};
}
