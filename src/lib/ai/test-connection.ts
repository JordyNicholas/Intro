import type { AiConnection, ConnectionTestResult } from '$lib/domain/ai-connection';
import { resolveProvider } from './registry';

const PING_SCHEMA = {
	type: 'object',
	properties: { ok: { type: 'boolean' } },
	required: ['ok'],
	additionalProperties: false
} as const;

export async function testConnection(connection: AiConnection): Promise<ConnectionTestResult> {
	if (connection.kind === 'manual') {
		return { ok: true, latencyMs: 0, model: 'manual' };
	}

	if (connection.kind === 'cli') {
		return {
			ok: false,
			code: 'external_blocked',
			message:
				'CLI providers need the desktop shell. Use API or Local for now, or choose Manual only.'
		};
	}

	if (connection.kind === 'local') {
		return {
			ok: false,
			code: 'unreachable',
			message: 'Ollama adapter lands next — use Gemini API or Manual only for this build.'
		};
	}

	if (
		connection.kind === 'api' &&
		connection.provider !== 'gemini' &&
		connection.provider !== 'noop'
	) {
		return {
			ok: false,
			code: 'unreachable',
			message: `${connection.provider} adapter is not wired yet. Use Gemini, or Manual only.`
		};
	}

	if (connection.provider === 'gemini' && !connection.apiKey?.trim()) {
		return { ok: false, code: 'unauthorized', message: 'API key is required.' };
	}

	if (!connection.model?.trim()) {
		return { ok: false, code: 'model_not_found', message: 'Model id is required.' };
	}

	const provider = resolveProvider(connection);
	if (!provider) {
		return {
			ok: false,
			code: 'unreachable',
			message: 'Could not resolve an LLM provider for this connection.'
		};
	}

	const started = Date.now();
	try {
		const result = await provider.completeJson<{ ok?: boolean }>({
			messages: [
				{
					role: 'system',
					content: 'Reply with JSON only.'
				},
				{
					role: 'user',
					content: 'Return {"ok":true} exactly.'
				}
			],
			schema: { ...PING_SCHEMA },
			timeoutMs: 30_000
		});

		if (result?.ok !== true) {
			return {
				ok: false,
				code: 'invalid_json',
				message: 'Model responded, but the ping payload was not {"ok":true}.'
			};
		}

		return {
			ok: true,
			latencyMs: Date.now() - started,
			model: connection.model
		};
	} catch (error) {
		const code =
			error && typeof error === 'object' && 'code' in error
				? String((error as { code: string }).code)
				: 'unreachable';
		const message = error instanceof Error ? error.message : 'Connection test failed.';
		return { ok: false, code, message };
	}
}
