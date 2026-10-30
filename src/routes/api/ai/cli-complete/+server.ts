import type { RequestHandler } from './$types';
import { cliFailureFromUnknown } from '$lib/ai/cli-error';
import { invokeCliComplete } from '$lib/ai/cli-spawn';
import { readDesktopCapabilities } from '$lib/desktop/capabilities';

/**
 * Desktop-only CLI completion. Requires INTRO_DESKTOP=1 (or Tauri-set env).
 * Spawns a local binary with provider-specific headless args.
 */
export const POST: RequestHandler = async ({ request }) => {
	const caps = readDesktopCapabilities();
	if (!caps.cliAllowed) {
		return Response.json(
			{
				ok: false,
				code: 'external_blocked',
				message: 'CLI completion requires the desktop shell (INTRO_DESKTOP=1).'
			},
			{ status: 403 }
		);
	}

	let body: {
		provider?: string;
		binaryPath?: string;
		model?: string;
		prompt?: string;
		timeoutMs?: number;
	};
	try {
		body = await request.json();
	} catch {
		return Response.json(
			{ ok: false, code: 'invalid_json', message: 'Body must be JSON.' },
			{ status: 400 }
		);
	}

	const provider = body.provider?.trim() || 'gemini-cli';
	const prompt = body.prompt?.trim();
	if (!prompt) {
		return Response.json(
			{ ok: false, code: 'missing_prompt', message: 'prompt is required.' },
			{ status: 400 }
		);
	}

	try {
		const text = await invokeCliComplete({
			provider,
			binaryPath: body.binaryPath,
			model: body.model,
			prompt,
			timeoutMs: body.timeoutMs ?? 60_000
		});
		return Response.json({ ok: true, text });
	} catch (error) {
		const failure = cliFailureFromUnknown(error);
		return Response.json(
			{
				ok: false,
				code: failure.code,
				message: failure.message,
				summary: failure.summary,
				detail: failure.detail
			},
			{ status: 422 }
		);
	}
};
