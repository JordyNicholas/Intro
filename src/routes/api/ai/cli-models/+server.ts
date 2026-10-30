import type { RequestHandler } from './$types';
import { cliFailureFromUnknown } from '$lib/ai/cli-error';
import { listCliModels } from '$lib/ai/cli-spawn';
import { readDesktopCapabilities } from '$lib/desktop/capabilities';

/**
 * Desktop-only: list models from a provider CLI (Cursor: `agent --list-models`).
 */
export const GET: RequestHandler = async ({ url }) => {
	const caps = readDesktopCapabilities();
	if (!caps.cliAllowed) {
		return Response.json(
			{
				ok: false,
				code: 'external_blocked',
				message: 'CLI model listing requires the desktop shell (INTRO_DESKTOP=1).'
			},
			{ status: 403 }
		);
	}

	const provider = url.searchParams.get('provider')?.trim() || 'cursor-cli';
	const binaryPath = url.searchParams.get('binaryPath')?.trim() || undefined;

	try {
		const { binary, models } = await listCliModels({ provider, binaryPath });
		return Response.json({ ok: true, provider, binary, models });
	} catch (error) {
		const failure = cliFailureFromUnknown(error);
		const status = failure.code === 'unsupported' ? 400 : 502;
		return Response.json(
			{
				ok: false,
				code: failure.code,
				message: failure.message,
				summary: failure.summary,
				detail: failure.detail,
				provider
			},
			{ status }
		);
	}
};
