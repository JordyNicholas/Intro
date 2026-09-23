import type { CompleteJsonInput, LlmProvider } from '$lib/domain/ai-connection';
import { invokeCliComplete } from './cli-spawn';
import { extractJson, withTimeout } from './json-response';

export type CliProviderOptions = {
	id: string;
	binaryPath?: string;
	model?: string;
	allowExternal?: boolean;
	timeoutMs?: number;
	/** Injected runner — default spawns via `invokeCliComplete` (same as `/api/ai/cli-complete`). */
	invoke?: (payload: {
		binaryPath?: string;
		model?: string;
		prompt: string;
		timeoutMs: number;
	}) => Promise<string>;
};

/**
 * CLI-backed LlmProvider. Only usable when the desktop shell allows process spawn.
 * Default invoke runs in-process (server /api/ai/test, generate) — not a relative browser fetch.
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
				'Return JSON only. No markdown fences. No commentary.',
				...input.messages.map((m) => `${m.role}: ${m.content}`),
				'JSON Schema:',
				JSON.stringify(input.schema)
			].join('\n\n');

			const invoke =
				options.invoke ??
				(async (payload) =>
					invokeCliComplete({
						provider: options.id,
						binaryPath: payload.binaryPath,
						model: payload.model,
						prompt: payload.prompt,
						timeoutMs: payload.timeoutMs
					}));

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
