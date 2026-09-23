import type { CompleteJsonInput, LlmProvider } from '$lib/domain/ai-connection';
import { extractJson, withTimeout } from './json-response';

export type CliProviderOptions = {
	id: string;
	binaryPath?: string;
	model?: string;
	allowExternal?: boolean;
	timeoutMs?: number;
	/** Injected runner — default uses /api/ai/cli-complete on desktop. */
	invoke?: (payload: {
		binaryPath?: string;
		model?: string;
		prompt: string;
		timeoutMs: number;
	}) => Promise<string>;
};

/**
 * CLI-backed LlmProvider. Only usable when the desktop shell allows process spawn.
 */
export function createCliProvider(options: CliProviderOptions): LlmProvider {
	return {
		id: options.id,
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
			const timeoutMs = input.timeoutMs ?? options.timeoutMs ?? 60_000;
			const prompt = [
				...input.messages.map((m) => `${m.role}: ${m.content}`),
				'Return JSON only that matches this JSON Schema:',
				JSON.stringify(input.schema)
			].join('\n\n');

			const invoke =
				options.invoke ??
				(async (payload) => {
					const res = await fetch('/api/ai/cli-complete', {
						method: 'POST',
						headers: { 'content-type': 'application/json' },
						body: JSON.stringify({ ...payload, provider: options.id })
					});
					const data = (await res.json()) as {
						ok?: boolean;
						text?: string;
						code?: string;
						message?: string;
					};
					if (!res.ok || !data.ok || !data.text) {
						throw Object.assign(new Error(data.message ?? 'CLI invoke failed.'), {
							code: data.code ?? 'unreachable'
						});
					}
					return data.text;
				});

			return withTimeout(timeoutMs, async () => {
				const text = await invoke({
					binaryPath: options.binaryPath,
					model: options.model,
					prompt,
					timeoutMs
				});
				return extractJson(text) as T;
			});
		}
	};
}
