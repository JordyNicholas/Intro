import { describe, expect, it } from 'vitest';
import { extractJson, mapHttpError, withTimeout } from './json-response';

describe('extractJson', () => {
	it('parses fenced and bare JSON', () => {
		expect(extractJson('{"a":1}')).toEqual({ a: 1 });
		expect(extractJson('```json\n{"b":2}\n```')).toEqual({ b: 2 });
	});

	it('rejects unquoted keys — ping stays strict JSON, no repair', () => {
		expect(() => extractJson('{ok:true}')).toThrow(/not valid JSON/);
		expect(() => extractJson("{'ok':true}")).toThrow(/not valid JSON/);
	});

	it('attaches rawText on schema_invalid errors', () => {
		try {
			extractJson('not json at all');
			expect.unreachable();
		} catch (error) {
			expect(error).toMatchObject({ code: 'schema_invalid', rawText: 'not json at all' });
		}
	});
});

describe('withTimeout', () => {
	it('maps a timer abort to timeout', async () => {
		await expect(
			withTimeout(20, (signal) => {
				return new Promise((_resolve, reject) => {
					signal.addEventListener('abort', () => {
						reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
					});
				});
			})
		).rejects.toMatchObject({ code: 'timeout' });
	});

	it('maps an external abort to aborted', async () => {
		const external = new AbortController();
		const pending = withTimeout(
			5_000,
			(signal) => {
				return new Promise((_resolve, reject) => {
					signal.addEventListener('abort', () => {
						reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
					});
				});
			},
			external.signal
		);
		external.abort();
		await expect(pending).rejects.toMatchObject({ code: 'aborted' });
	});
});

describe('mapHttpError', () => {
	it('maps HTTP 429 to rate_limited', () => {
		expect(mapHttpError(429, 'Too Many Requests', 'OpenAI')).toMatchObject({
			code: 'rate_limited'
		});
	});
});
