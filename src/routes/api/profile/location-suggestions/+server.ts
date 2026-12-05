import type { RequestHandler } from './$types';
import { cityQuery, photonEndpoint, readLocationJson, searchPhoton } from '$lib/profile/photon';

const noStore = { 'cache-control': 'no-store' };

export const POST: RequestHandler = async ({ request, url }) => {
	const origin = request.headers.get('origin');
	if (origin && origin !== url.origin)
		return Response.json({ status: 'invalid' }, { status: 403, headers: noStore });
	if (!request.headers.get('content-type')?.startsWith('application/json'))
		return Response.json({ status: 'invalid' }, { status: 415, headers: noStore });
	const endpoint = photonEndpoint(process.env.INTRO_PHOTON_URL);
	if (!endpoint) return Response.json({ status: 'disabled' }, { status: 503, headers: noStore });
	let input: { query?: unknown; lang?: unknown } | null;
	try {
		input = (await readLocationJson(request, 2048)) as typeof input;
	} catch {
		return Response.json({ status: 'invalid' }, { status: 400, headers: noStore });
	}
	const query = cityQuery(input?.query);
	if (!query) return Response.json({ status: 'invalid' }, { status: 400, headers: noStore });
	try {
		const labels = await searchPhoton(
			endpoint,
			query,
			input?.lang === 'pt' ? 'pt' : 'en',
			request.signal
		);
		return Response.json({ status: 'ok', labels }, { headers: noStore });
	} catch {
		return Response.json({ status: 'unavailable' }, { status: 502, headers: noStore });
	}
};
