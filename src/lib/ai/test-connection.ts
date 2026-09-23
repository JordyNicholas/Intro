import type { AiConnection, ConnectionTestResult } from '$lib/domain/ai-connection';
import { DEFAULT_ENDPOINTS } from '$lib/domain/ai-connection';
import { readDesktopCapabilities } from '$lib/desktop/capabilities';
import { listOllamaModels, ollamaModelAvailable } from './ollama';
import { resolveProvider } from './registry';
import { buildPrompt } from './prompts';

export async function testConnection(connection: AiConnection): Promise<ConnectionTestResult> {
	if (connection.kind === 'manual') {
		return { ok: true, latencyMs: 0, model: 'manual' };
	}

	if (connection.kind === 'cli') {
		const caps = readDesktopCapabilities();
		if (!caps.cliAllowed) {
			return {
				ok: false,
				code: 'external_blocked',
				message:
					'CLI providers need the desktop shell. Use API or Local for now, or choose Manual only.'
			};
		}
	}

	if (connection.kind === 'api' && !connection.apiKey?.trim() && connection.provider !== 'noop') {
		return { ok: false, code: 'unauthorized', message: 'API key is required.' };
	}

	if (connection.kind !== 'cli' && !connection.model?.trim()) {
		return { ok: false, code: 'model_not_found', message: 'Model id is required.' };
	}

	if (connection.kind === 'local' && connection.provider === 'ollama') {
		const endpoint = connection.endpoint?.trim() || DEFAULT_ENDPOINTS.ollama;
		try {
			const { names } = await listOllamaModels(endpoint);
			if (names.length === 0) {
				return {
					ok: false,
					code: 'model_not_found',
					message: `Ollama is reachable at ${endpoint}, but no models are installed. Run ollama pull ${connection.model}.`
				};
			}
			if (!ollamaModelAvailable(names, connection.model!)) {
				return {
					ok: false,
					code: 'model_not_found',
					message: `Model "${connection.model}" is not on this Ollama daemon. Available: ${names.slice(0, 8).join(', ')}${names.length > 8 ? '…' : ''}.`
				};
			}
		} catch (error) {
			const code =
				error && typeof error === 'object' && 'code' in error
					? String((error as { code: string }).code)
					: 'unreachable';
			const message = error instanceof Error ? error.message : 'Ollama not reachable.';
			return { ok: false, code, message };
		}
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
		const ping = buildPrompt('connection_test', {});
		const result = await provider.completeJson<{ ok?: boolean }>({
			messages: ping.messages,
			schema: ping.schema,
			timeoutMs: connection.kind === 'local' || connection.kind === 'cli' ? 60_000 : 30_000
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
			model: connection.model || connection.provider
		};
	} catch (error) {
		const code =
			error && typeof error === 'object' && 'code' in error
				? String((error as { code: string }).code)
				: 'unreachable';
		let message = error instanceof Error ? error.message : 'Connection test failed.';
		const raw =
			error && typeof error === 'object' && 'rawText' in error
				? String((error as { rawText?: string }).rawText ?? '')
				: '';
		if (raw.trim()) {
			const snippet = raw.trim().replace(/\s+/g, ' ').slice(0, 180);
			message = `${message} Provider said: ${snippet}${raw.trim().length > 180 ? '…' : ''}`;
		}
		return { ok: false, code, message };
	}
}
