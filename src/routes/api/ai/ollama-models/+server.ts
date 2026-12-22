import type { RequestHandler } from './$types';
import { DEFAULT_ENDPOINTS } from '$lib/domain/ai-connection';
import { listOllamaModels } from '$lib/ai/ollama';
import { validApiBaseUrl } from '$lib/ai/provider-http';

/**
 * Proxy Ollama `/api/tags` so the AI wizard can list installed models
 * without relying on browser CORS to the local daemon.
 */
export const GET: RequestHandler = async ({ url }) => {
	const endpoint =
		url.searchParams.get('endpoint')?.trim() ||
		DEFAULT_ENDPOINTS.ollama ||
		'http://127.0.0.1:11434';

	if (!validApiBaseUrl(endpoint)) {
		return Response.json(
			{
				ok: false,
				code: 'invalid_url',
				message: 'Use an HTTP(S) endpoint without credentials, query parameters or a fragment.'
			},
			{ status: 400 }
		);
	}

	try {
		const { names } = await listOllamaModels(endpoint, 8_000);
		return Response.json({ ok: true, endpoint, models: names });
	} catch (error) {
		const code =
			error && typeof error === 'object' && 'code' in error
				? String((error as { code: string }).code)
				: 'unreachable';
		const message = error instanceof Error ? error.message : 'Ollama not reachable.';
		return Response.json({ ok: false, code, message, endpoint }, { status: 502 });
	}
};
