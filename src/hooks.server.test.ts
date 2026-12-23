import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RequestEvent } from '@sveltejs/kit';
import { handle } from './hooks.server';
import { studioSessionSecret } from '$lib/desktop/studio-session.server';

vi.mock('$lib/desktop/studio-session.server', () => ({ studioSessionSecret: vi.fn() }));

const origin = 'http://127.0.0.1:4317';
const resolve = vi.fn(async () => new Response('resolved'));

async function request(path: string, headers: Record<string, string>, method = 'GET') {
	const url = new URL(path, origin);
	return handle({
		event: {
			url,
			request: new Request(url, { method, headers: { Host: url.host, ...headers } })
		} as RequestEvent,
		resolve
	});
}

afterEach(() => {
	vi.unstubAllEnvs();
	vi.resetAllMocks();
});

describe('owned Studio browser boundary', () => {
	it('does not constrain the explicit browser development build', async () => {
		expect((await request('/api/job/ingest', { Host: 'dev.example' }, 'POST')).status).toBe(200);
	});
	it('rejects DNS rebinding, foreign origins and same-site sibling origins', async () => {
		vi.stubEnv('ORIGIN', origin);
		vi.mocked(studioSessionSecret).mockReturnValue('fixture');
		const foreignRequests: Record<string, string>[] = [
			{ Host: 'other.example' },
			{ Origin: 'https://foreign.example' },
			{ Origin: 'http://127.0.0.1:9999' },
			{ 'Sec-Fetch-Site': 'same-site' },
			{ 'Sec-Fetch-Site': 'cross-site' }
		];
		for (const headers of foreignRequests) {
			expect((await request('/api/sync', headers, 'POST')).status).toBe(403);
		}
		expect(resolve).not.toHaveBeenCalled();
		expect(
			(await request('/api/sync', { Origin: origin, 'Sec-Fetch-Site': 'same-origin' }, 'POST'))
				.status
		).toBe(200);
	});
	it('allows the initial splash document but not cross-site API navigation', async () => {
		vi.stubEnv('ORIGIN', origin);
		vi.mocked(studioSessionSecret).mockReturnValue('fixture');
		const nav = {
			'Sec-Fetch-Site': 'cross-site',
			'Sec-Fetch-Mode': 'navigate',
			'Sec-Fetch-Dest': 'document'
		};
		expect((await request('/', nav)).status).toBe(200);
		expect((await request('/api/sync', nav)).status).toBe(403);
		expect((await request('/', nav, 'POST')).status).toBe(403);
	});
});
