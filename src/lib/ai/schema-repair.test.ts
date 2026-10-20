import { describe, expect, it, vi } from 'vitest';
import type { LlmProvider } from '$lib/domain/ai-connection';
import { completeWithSchemaRepair } from './schema-repair';

const input = {
	messages: [{ role: 'user' as const, content: 'ping' }],
	schema: { type: 'object' }
};

describe('completeWithSchemaRepair', () => {
	it('returns the first valid payload without retry', async () => {
		const completeJson = vi.fn().mockResolvedValue({ headerLines: ['A'], sections: [] });
		const provider: LlmProvider = { id: 'test', completeJson };
		const result = await completeWithSchemaRepair(provider, input, (raw) => {
			if (!raw || typeof raw !== 'object' || !('headerLines' in raw)) {
				return { ok: false, message: 'bad' };
			}
			return { ok: true, value: raw };
		});
		expect(result.repaired).toBe(false);
		expect(completeJson).toHaveBeenCalledTimes(1);
		expect(completeJson.mock.calls[0]?.[0]).toMatchObject({ skipRepair: true });
	});

	it('retries once after a schema failure', async () => {
		const completeJson = vi
			.fn()
			.mockResolvedValueOnce({ nope: true })
			.mockResolvedValueOnce({ headerLines: ['A'], sections: [] });
		const provider: LlmProvider = { id: 'test', completeJson };
		const result = await completeWithSchemaRepair(provider, input, (raw) => {
			if (!raw || typeof raw !== 'object' || !('headerLines' in raw)) {
				return { ok: false, message: 'bad' };
			}
			return { ok: true, value: raw };
		});
		expect(result.repaired).toBe(true);
		expect(completeJson).toHaveBeenCalledTimes(2);
	});

	it('throws schema_invalid when repair still fails', async () => {
		const completeJson = vi.fn().mockResolvedValue({ nope: true });
		const provider: LlmProvider = { id: 'test', completeJson };
		await expect(
			completeWithSchemaRepair(provider, input, () => ({ ok: false, message: 'bad' }))
		).rejects.toMatchObject({ code: 'schema_invalid' });
		expect(completeJson).toHaveBeenCalledTimes(2);
	});

	it('does not retry rate_limited', async () => {
		const completeJson = vi
			.fn()
			.mockRejectedValue(Object.assign(new Error('429'), { code: 'rate_limited' }));
		const provider: LlmProvider = { id: 'test', completeJson };
		await expect(
			completeWithSchemaRepair(provider, input, (raw) => ({ ok: true, value: raw }))
		).rejects.toMatchObject({ code: 'rate_limited' });
		expect(completeJson).toHaveBeenCalledTimes(1);
	});
});
