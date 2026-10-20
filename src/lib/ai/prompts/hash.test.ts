import { describe, expect, it } from 'vitest';
import { fnv1aHex, hashPrompt, normalizePromptText } from './hash';

const HEX = /^[0-9a-f]+$/;

describe('normalizePromptText', () => {
	it('turns CRLF into LF', () => {
		expect(normalizePromptText('a\r\nb\r\nc')).toBe('a\nb\nc');
	});

	it('trims trailing spaces and tabs on every line', () => {
		expect(normalizePromptText('hello  \nworld\t\n')).toBe('hello\nworld\n');
	});
});

describe('fnv1aHex', () => {
	it('returns a lowercase hex string', () => {
		const hex = fnv1aHex('intro');
		expect(hex).toMatch(HEX);
		expect(hex.length).toBeGreaterThan(0);
	});
});

describe('hashPrompt', () => {
	it('is stable for the same system+user pair', () => {
		const first = hashPrompt('system instructions', '{"ok":true}');
		const second = hashPrompt('system instructions', '{"ok":true}');
		expect(first).toMatch(HEX);
		expect(first).toBe(second);
	});

	it('changes when the instructions change', () => {
		const original = hashPrompt('Return JSON only.', '{"lang":"en"}');
		const revised = hashPrompt('Return JSON only. Prefer omit.', '{"lang":"en"}');
		expect(original).toMatch(HEX);
		expect(revised).toMatch(HEX);
		expect(revised).not.toBe(original);
	});

	it('is invariant to CRLF versus LF in the system text', () => {
		const lf = hashPrompt('line one\nline two', '{}');
		const crlf = hashPrompt('line one\r\nline two', '{}');
		expect(lf).toMatch(HEX);
		expect(crlf).toBe(lf);
	});

	it('is invariant to trailing spaces at the end of each line', () => {
		const trimmed = hashPrompt('keep facts\nno guesses', '{"a":1}');
		const padded = hashPrompt('keep facts  \nno guesses\t', '{"a":1}');
		expect(trimmed).toMatch(HEX);
		expect(padded).toBe(trimmed);
	});
});
