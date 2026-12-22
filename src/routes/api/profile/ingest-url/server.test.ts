import { expect, it, vi } from 'vitest';
import { providerFromConnection } from '$lib/profile/normalize-with-llm';
import { POST } from './+server';

vi.mock('$lib/profile/normalize-with-llm', () => ({
	normalizeProfileWithLlm: vi.fn(),
	providerFromConnection: vi.fn()
}));

it('blocks a non-public profile URL before fetching or invoking a provider and offers PDF or paste', async () => {
	const response = await POST({
		request: new Request('http://localhost/api/profile/ingest-url', {
			method: 'POST',
			body: JSON.stringify({ url: 'http://127.0.0.1/fixture', assist: true })
		})
	} as Parameters<typeof POST>[0]);
	expect(response.status).toBe(422);
	expect(await response.json()).toMatchObject({
		ok: false,
		code: 'blocked_url',
		fallback: 'paste_or_pdf'
	});
	expect(providerFromConnection).not.toHaveBeenCalled();
});
