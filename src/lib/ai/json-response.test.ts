import { describe, expect, it } from 'vitest';
import { extractJson } from './json-response';

describe('extractJson', () => {
	it('parses fenced and bare JSON', () => {
		expect(extractJson('{"a":1}')).toEqual({ a: 1 });
		expect(extractJson('```json\n{"b":2}\n```')).toEqual({ b: 2 });
	});

	it('attaches rawText on invalid_json errors', () => {
		try {
			extractJson('not json at all');
			expect.unreachable();
		} catch (error) {
			expect(error).toMatchObject({ code: 'invalid_json', rawText: 'not json at all' });
		}
	});
});
