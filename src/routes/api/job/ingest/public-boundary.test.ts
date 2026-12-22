import { expect, it, vi } from 'vitest';
import { providerFromConnection } from '$lib/profile/normalize-with-llm';
import { POST } from './+server';

vi.mock('$lib/profile/normalize-with-llm', () => ({
	providerFromConnection: vi.fn()
}));

it('rejects a non-public job destination even if its URL has a plausible job-title slug', async () => {
	const response = await POST({
		request: new Request('http://localhost/api/job/ingest', {
			method: 'POST',
			body: JSON.stringify({ url: 'http://127.0.0.1/jobs/senior-platform-engineer', assist: true })
		})
	} as Parameters<typeof POST>[0]);
	expect(response.status).toBe(422);
	expect(await response.json()).toMatchObject({
		ok: false,
		code: 'blocked_url',
		fallback: 'paste'
	});
	expect(providerFromConnection).not.toHaveBeenCalled();
});
