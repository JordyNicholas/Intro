import type { RequestHandler } from './$types';
import type { AiConnection, ConnectionTestResult } from '$lib/domain/ai-connection';
import { testConnection } from '$lib/ai/test-connection';

export const POST: RequestHandler = async ({ request }) => {
	let body: AiConnection;
	try {
		body = (await request.json()) as AiConnection;
	} catch {
		const fail: ConnectionTestResult = {
			ok: false,
			code: 'invalid_json',
			message: 'Request body must be JSON.'
		};
		return Response.json(fail, { status: 400 });
	}

	const result = await testConnection(body);
	return Response.json(result, { status: result.ok ? 200 : 422 });
};
