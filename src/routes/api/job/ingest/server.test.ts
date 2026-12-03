import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveProvider } from '$lib/ai/registry';
import { fetchPageText } from '$lib/job/fetch-page';
import type { AiConnection, LlmProvider } from '$lib/domain/ai-connection';
import { POST } from './+server';

vi.mock('$lib/job/fetch-page', () => ({ fetchPageText: vi.fn() }));
vi.mock('$lib/ai/registry', () => ({ resolveProvider: vi.fn() }));

const url = 'https://example.com/jobs/senior-platform-engineer';
const text = 'Acme Cloud is hiring a Platform Engineer to develop reliable TypeScript services.';
const connection: AiConnection = { kind: 'local', provider: 'ollama', status: 'ready' };
const completeJson = vi.fn<LlmProvider['completeJson']>();

async function ingest(body: Record<string, unknown>) {
	const request = new Request('http://localhost/api/job/ingest', {
		method: 'POST',
		body: JSON.stringify(body)
	});
	const result = await POST({ request } as Parameters<typeof POST>[0]);
	expect(result.ok).toBe(true);
	return result.json();
}

describe('job import outcome', () => {
	beforeEach(() => {
		vi.resetAllMocks();
		vi.mocked(resolveProvider).mockReturnValue({
			id: 'fixture',
			completeJson: completeJson as LlmProvider['completeJson']
		});
		vi.mocked(fetchPageText).mockResolvedValue({
			ok: false,
			code: 'fetch_failed',
			message: 'Could not fetch the job page.'
		});
	});

	it.each(['fetch_failed', 'timeout'] as const)(
		'keeps %s and the posted text when AI refines the paste fallback',
		async (code) => {
			vi.mocked(fetchPageText).mockResolvedValueOnce({ ok: false, code, message: 'Fetch failed.' });
			completeJson.mockResolvedValue({ jobTitle: 'Platform Engineer', keywords: ['TypeScript'] });
			const reply = await ingest({ url, text, assist: true, connection });
			expect(reply).toMatchObject({
				outcome: { source: 'paste_fallback', assistance: 'llm', fetchFailure: code },
				job: { source: 'paste', url, rawText: text },
				via: 'paste_fallback+llm'
			});
			expect(completeJson).toHaveBeenCalledOnce();
		}
	);

	it('returns the timeout and paste recovery when there is no title or description', async () => {
		vi.mocked(fetchPageText).mockResolvedValueOnce({
			ok: false,
			code: 'timeout',
			message: 'The page took too long to load.'
		});
		const request = new Request('http://localhost/api/job/ingest', {
			method: 'POST',
			body: JSON.stringify({ url: 'https://example.com/' })
		});
		const response = await POST({ request } as Parameters<typeof POST>[0]);
		expect(response.status).toBe(422);
		expect(await response.json()).toMatchObject({ ok: false, code: 'timeout', fallback: 'paste' });
	});

	it('reports title-only recovery and skips the provider with no description', async () => {
		const reply = await ingest({ url, assist: true, connection });
		expect(reply).toMatchObject({
			outcome: {
				source: 'url_title',
				assistance: 'needs_description',
				fetchFailure: 'fetch_failed'
			},
			job: { source: 'url', url, jobTitle: 'Senior Platform Engineer', rawText: '' }
		});
		expect(resolveProvider).not.toHaveBeenCalled();
		expect(completeJson).not.toHaveBeenCalled();
	});

	it('describes a direct paste with assistance off', async () => {
		const reply = await ingest({ text });
		expect(reply.outcome).toEqual({ source: 'paste', assistance: 'off' });
		expect(fetchPageText).not.toHaveBeenCalled();
	});
});
