import { createHmac } from 'node:crypto';
import type { RequestHandler } from './$types';
import { studioSessionSecret } from '$lib/desktop/studio-session.server';

export const GET: RequestHandler = ({ url }) => {
	const challenge = url.searchParams.get('challenge');
	const secret = studioSessionSecret();
	if (!secret || !challenge || !/^[a-f0-9]{64}$/.test(challenge))
		return new Response(null, { status: 404, headers: { 'cache-control': 'no-store' } });
	return new Response(null, {
		status: 204,
		headers: {
			'x-intro-studio-proof': createHmac('sha256', secret).update(challenge).digest('hex'),
			'cache-control': 'no-store'
		}
	});
};
