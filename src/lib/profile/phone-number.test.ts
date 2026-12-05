import { describe, expect, it } from 'vitest';
import { formatProfilePhone } from './phone-number';

describe('profile phone formatting', () => {
	it('formats a national Brazilian mobile only when its country code is selected', () => {
		expect(formatProfilePhone('(11) 98765-4321', 'BR')).toEqual({
			value: '+55 11 98765 4321',
			country: 'BR',
			verified: true
		});
		expect(formatProfilePhone('(11) 98765-4321', null)).toEqual({
			value: '(11) 98765-4321',
			country: null,
			verified: false
		});
	});

	it('prefers an explicit international code to the selected default', () => {
		expect(formatProfilePhone('+1 2025550123', 'BR')).toEqual({
			value: '+1 202 555 0123',
			country: 'US',
			verified: true
		});
	});

	it('keeps extensions, extra digits, and unverified numbers exactly as entered', () => {
		for (const raw of ['+1 202 555 0123 x456', '+1 202 555 01234', '+', '123', '  n/a  ']) {
			expect(formatProfilePhone(raw, 'US')).toEqual({
				value: raw,
				country: 'US',
				verified: false
			});
		}
	});

	it('accepts an empty optional field', () => {
		expect(formatProfilePhone('', null)).toEqual({ value: '', country: null, verified: true });
	});
});
