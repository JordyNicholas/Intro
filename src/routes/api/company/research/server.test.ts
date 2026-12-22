import { afterEach, expect, it, vi } from 'vitest';
import { fetchPageText } from '$lib/job/fetch-page';
import { providerFromConnection } from '$lib/profile/normalize-with-llm';
import { POST } from './+server';

vi.mock('$lib/job/fetch-page', async (original) => ({
	...(await original<typeof import('$lib/job/fetch-page')>()),
	fetchPageText: vi.fn()
}));
vi.mock('$lib/profile/normalize-with-llm', () => ({ providerFromConnection: vi.fn() }));

const website = 'https://fixture.example/';
function research(body: Record<string, unknown>) {
	return POST({
		request: new Request('http://localhost/api/company/research', {
			method: 'POST',
			body: JSON.stringify(body)
		})
	} as Parameters<typeof POST>[0]);
}
afterEach(() => {
	vi.resetAllMocks();
	vi.unstubAllGlobals();
});

it('uses only the already-read home and scoped associated pages, without an unbounded second home fetch', async () => {
	const unsafeFetch = vi.fn();
	vi.stubGlobal('fetch', unsafeFetch);
	vi.mocked(fetchPageText)
		.mockResolvedValueOnce({
			ok: true,
			finalUrl: website,
			text: 'We build reliable systems for regional retailers and support customers around the globe.',
			aboutLinks: [website + 'about', website + 'careers', website + 'company']
		})
		.mockResolvedValueOnce({
			ok: true,
			finalUrl: website + 'about',
			text: 'We build reliable services for logistics teams around the world.'
		})
		.mockResolvedValueOnce({
			ok: false,
			code: 'blocked_url',
			message: 'Use permitted public pages.'
		});
	const result = await research({ website, assist: false });
	expect(result.ok).toBe(true);
	expect((await result.json()).warnings).toEqual(['Use permitted public pages.']);
	expect(fetchPageText).toHaveBeenCalledTimes(3);
	expect(fetchPageText).toHaveBeenCalledWith(
		website + 'about',
		8000,
		'general',
		new URL(website).origin
	);
	expect(fetchPageText).toHaveBeenCalledWith(
		website + 'careers',
		8000,
		'general',
		new URL(website).origin
	);
	expect(unsafeFetch).not.toHaveBeenCalled();
});

it('does not invoke a provider or associated pages after a blocked home without user notes', async () => {
	vi.mocked(fetchPageText).mockResolvedValueOnce({
		ok: false,
		code: 'blocked_url',
		message: 'Use permitted public pages.'
	});
	const result = await research({ website, assist: true, jobCompanyName: 'Fixture Studio' });
	expect(result.status).toBe(422);
	expect(await result.json()).toMatchObject({
		ok: false,
		code: 'no_facts',
		warnings: ['Use permitted public pages.']
	});
	expect(fetchPageText).toHaveBeenCalledOnce();
	expect(providerFromConnection).not.toHaveBeenCalled();
});
