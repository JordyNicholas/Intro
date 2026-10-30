import type { AiConnection, ConnectionTestResult } from '$lib/domain/ai-connection';
import { DEFAULT_ENDPOINTS } from '$lib/domain/ai-connection';
import { readDesktopCapabilities } from '$lib/desktop/capabilities';
import { listOllamaModels, ollamaModelAvailable } from './ollama';
import { resolveProvider } from './registry';
import { buildPrompt } from './prompts';

/** Ping-only: strip fences/prose and accept unquoted keys / single quotes for {ok:true}. */
export function parseConnectionPing(text: string): unknown {
	const trimmed = text.trim();
	const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
	const candidate = (fenced?.[1] ?? trimmed).trim();
	const start = candidate.indexOf('{');
	const end = candidate.lastIndexOf('}');
	if (start === -1 || end === -1 || end < start) {
		throw Object.assign(new Error('Model response did not contain JSON.'), {
			code: 'schema_invalid',
			rawText: trimmed
		});
	}
	const slice = candidate.slice(start, end + 1);
	try {
		return JSON.parse(slice);
	} catch {
		const relaxed = slice
			.replace(/'([^']*)'/g, (_match, inner: string) => JSON.stringify(inner))
			.replace(/([{,]\s*)([A-Za-z_][A-Za-z0-9_]*)\s*:/g, '$1"$2":');
		try {
			return JSON.parse(relaxed);
		} catch {
			throw Object.assign(new Error('Model response was not valid JSON.'), {
				code: 'schema_invalid',
				rawText: trimmed
			});
		}
	}
}

const DETAIL_MAX = 1_200;

/** Format a provider payload for the wizard failure panel. */
export function formatTestDetail(value: unknown, max = DETAIL_MAX): string {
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
	const trimmed = text.trim();
	if (trimmed.length <= max) return trimmed;
	return `${trimmed.slice(0, max)}…`;
}

/** Ping succeeds only on boolean `ok === true` — not `"true"` or `1`. */
export function isConnectionPingOk(value: unknown): boolean {
	if (!value || typeof value !== 'object') return false;
	const record = value as Record<string, unknown>;
	// Cursor print envelope accidentally parsed as the ping body
	if ('result' in record && (record.type === 'result' || typeof record.is_error === 'boolean')) {
		return false;
	}
	return record.ok === true;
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
			return parseConnectionPing(inner);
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
		const rawResult = await provider.completeJson<unknown>({
			messages: ping.messages,
			schema: ping.schema,
			timeoutMs: connection.kind === 'local' || connection.kind === 'cli' ? 60_000 : 30_000,
			skipRepair: true
		});
		const result = coercePingPayload(rawResult);

		if (!isConnectionPingOk(result)) {
			return {
				ok: false,
				code: 'invalid_json',
				message: 'Model responded, but the ping payload was not {"ok":true}.',
				detail: formatTestDetail(result)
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
		const raw =
			error && typeof error === 'object' && 'rawText' in error
				? String((error as { rawText?: string }).rawText ?? '')
				: '';
		// Recover only a schema_invalid ping body. Spawn/argv/CLI failures stay visible.
		if ((code === 'schema_invalid' || code === 'invalid_json') && raw.trim()) {
			try {
				const recovered = coercePingPayload(parseConnectionPing(raw));
				if (isConnectionPingOk(recovered)) {
					return {
						ok: true,
						latencyMs: Date.now() - started,
						model: connection.model || connection.provider
					};
				}
			} catch {
				// Fall through to the original provider error.
			}
		}
		const message = error instanceof Error ? error.message : 'Connection test failed.';
		return {
			ok: false,
			code,
			message,
			detail: raw.trim() ? formatTestDetail(raw) : undefined
		};
	}
}
