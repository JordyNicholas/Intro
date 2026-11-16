import { describe, expect, it } from 'vitest';
import { errorCodeFrom, type GenerationErrorCode } from './generation-trace';

const CODES: GenerationErrorCode[] = [
	'timeout',
	'unauthorized',
	'model_not_found',
	'unreachable',
	'cli_workspace_trust',
	'schema_invalid',
	'aborted',
	'rate_limited',
	'unknown'
];

describe('errorCodeFrom', () => {
	it('maps each known err.code onto itself', () => {
		for (const code of CODES) {
			expect(errorCodeFrom(Object.assign(new Error('x'), { code }))).toBe(code);
		}
	});

	it('remaps provider invalid_json onto schema_invalid', () => {
		expect(errorCodeFrom(Object.assign(new Error('x'), { code: 'invalid_json' }))).toBe(
			'schema_invalid'
		);
	});

	it('maps AbortError by name to aborted', () => {
		const named = Object.assign(new Error('aborted'), { name: 'AbortError' });
		expect(errorCodeFrom(named)).toBe('aborted');
		expect(errorCodeFrom(new DOMException('The operation was aborted.', 'AbortError'))).toBe(
			'aborted'
		);
	});

	it('maps status 429 to rate_limited', () => {
		expect(errorCodeFrom({ status: 429 })).toBe('rate_limited');
		expect(errorCodeFrom(Object.assign(new Error('rate'), { status: 429 }))).toBe('rate_limited');
		expect(errorCodeFrom(new Error('429'))).toBe('rate_limited');
	});

	it('maps new Error("x") to unknown', () => {
		expect(errorCodeFrom(new Error('x'))).toBe('unknown');
	});

	it('maps null to unknown', () => {
		expect(errorCodeFrom(null)).toBe('unknown');
	});

	it('maps a string to unknown', () => {
		expect(errorCodeFrom('timeout')).toBe('unknown');
	});

	it('maps an unexpected code to unknown', () => {
		expect(errorCodeFrom(Object.assign(new Error('x'), { code: 'nope' }))).toBe('unknown');
		expect(errorCodeFrom({ code: 'rate_limit' })).toBe('unknown');
	});
});
