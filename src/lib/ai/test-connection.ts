import type { AiConnection, ConnectionTestResult } from '$lib/domain/ai-connection';
import { cliFailureFromUnknown } from './cli-error';
import { DEFAULT_ENDPOINTS } from '$lib/domain/ai-connection';
import { readDesktopCapabilities } from '$lib/desktop/capabilities';
import { listOllamaModels, ollamaModelAvailable } from './ollama';
import { resolveProvider } from './registry';
import { buildPrompt } from './prompts';
import { extractJson } from './json-response';
import { redactProviderSecret, validApiBaseUrl } from './provider-http';

const DETAIL_MAX = 1_200;

/** Format a provider payload for the wizard failure panel. */
export function formatTestDetail(value: unknown, max = DETAIL_MAX, secret?: string): string {
	const text =
		typeof value === 'string'
			? value
			: (() => {
					try {
						return JSON.stringify(value, null, 2);
					} catch {
						return String(value);
					}
				})();
	const trimmed = redactProviderSecret(text, secret).trim();
	if (trimmed.length <= max) return trimmed;
	return `${trimmed.slice(0, max)}…`;
}

/** Accept common ping shapes (`true`, `"true"`, `1`) after JSON parse. */
export function isConnectionPingOk(value: unknown): boolean {
	if (!value || typeof value !== 'object') return false;
	const record = value as Record<string, unknown>;
	// Cursor print envelope accidentally parsed as the ping body
	if ('result' in record && (record.type === 'result' || typeof record.is_error === 'boolean')) {
		return false;
	}
	const ok = record.ok;
	return ok === true || ok === 'true' || ok === 1;
}

/**
 * If completeJson returned a Cursor print envelope, peel `.result` and re-parse.
 */
export function coercePingPayload(value: unknown): unknown {
	if (!value || typeof value !== 'object') return value;
	const record = value as Record<string, unknown>;
	const looksLikeEnvelope =
		'result' in record && (record.type === 'result' || typeof record.is_error === 'boolean');
	if (!looksLikeEnvelope) return value;
	const inner = record.result;
	if (typeof inner === 'string') {
		try {
			return extractJson(inner);
		} catch {
			return { __raw: inner };
		}
	}
	if (inner && typeof inner === 'object') return inner;
	return value;
}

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

	if (
		(connection.kind === 'api' && !validApiBaseUrl(connection.baseUrl, connection.apiKey)) ||
		(connection.kind === 'local' && !validApiBaseUrl(connection.endpoint))
	) {
		return {
			ok: false,
			code: 'invalid_url',
			message: 'Use an HTTP(S) provider URL without credentials, query parameters or a fragment.',
			summary: {
				en: 'Use an HTTP(S) provider URL without credentials, query parameters or a fragment.',
				pt: 'Use uma URL HTTP(S) de provedor sem credenciais, parâmetros de consulta ou fragmento.'
			}
		};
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
			const failure = cliFailureFromUnknown(error);
			return {
				ok: false,
				code: failure.code,
				message: failure.message,
				summary: failure.summary,
				detail: failure.detail
			};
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
		const rawResult = await provider.completeJson<unknown>({
			messages: ping.messages,
			schema: ping.schema,
			timeoutMs: connection.kind === 'local' || connection.kind === 'cli' ? 60_000 : 30_000
		});
		const result = coercePingPayload(rawResult);

		if (!isConnectionPingOk(result)) {
			return {
				ok: false,
				code: 'invalid_json',
				message: 'Model responded, but the ping payload was not {"ok":true}.',
				detail: formatTestDetail(result, DETAIL_MAX, connection.apiKey)
			};
		}

		return {
			ok: true,
			latencyMs: Date.now() - started,
			model: connection.model || connection.provider
		};
	} catch (error) {
		const failure = cliFailureFromUnknown(error);
		const raw =
			error && typeof error === 'object' && 'rawText' in error
				? String((error as { rawText?: string }).rawText ?? '')
				: '';
		return {
			ok: false,
			code: failure.code,
			message: redactProviderSecret(failure.message, connection.apiKey),
			summary: {
				en: redactProviderSecret(failure.summary.en, connection.apiKey),
				pt: redactProviderSecret(failure.summary.pt, connection.apiKey)
			},
			detail:
				failure.detail || raw.trim()
					? formatTestDetail(failure.detail ?? raw, DETAIL_MAX, connection.apiKey)
					: undefined
		};
	}
}
