import { describe, expect, it } from 'vitest';
import {
	fnv1aHex,
	fnv1aHexUtf16,
	hashPrompt,
	normalizePromptText,
	PROMPT_HASH_FIELD_SEP
} from './hash';

const HEX = /^[0-9a-f]{8}$/;

describe('normalizePromptText', () => {
	it('turns CRLF into LF', () => {
		expect(normalizePromptText('a\r\nb\r\nc')).toBe('a\nb\nc');
	});

	it('trims trailing spaces and tabs on every line', () => {
		expect(normalizePromptText('hello  \nworld\t\n')).toBe('hello\nworld\n');
	});
});

describe('fnv1aHex (UTF-8, B1 / B4)', () => {
	it('matches published FNV-1a 32-bit UTF-8 vectors', () => {
		expect(fnv1aHex('')).toBe('811c9dc5');
		expect(fnv1aHex('a')).toBe('e40c292c');
		expect(fnv1aHex('foobar')).toBe('bf9cf968');
	});

	it('hashes pt-BR text with accents as UTF-8, not UTF-16', () => {
		const pt = 'ação, experiência, requisitos da vaga';
		expect(fnv1aHex(pt)).toMatch(HEX);
		expect(fnv1aHex(pt)).not.toBe(fnv1aHexUtf16(pt));
		expect(fnv1aHex(pt)).not.toBe(fnv1aHex('acao, experiencia, requisitos da vaga'));
		expect(fnv1aHex('ação')).toBe('0b2cde09');
		expect(fnv1aHex('ação'.normalize('NFD'))).toBe('0b2cde09');
	});

	it('hashes a 4-byte code point as UTF-8 bytes, not two UTF-16 units', () => {
		const grin = '😀';
		expect(fnv1aHex(grin)).toBe('33a29608');
		expect(fnv1aHex(grin)).not.toBe(fnv1aHexUtf16(grin));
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

	it('B2: inserts a separator so concatenated fields cannot collide', () => {
		expect(PROMPT_HASH_FIELD_SEP).toBe('\u001e');
		expect(hashPrompt('ab', 'c')).not.toBe(hashPrompt('a', 'bc'));
		expect(hashPrompt('x', '')).not.toBe(hashPrompt('', 'x'));
		expect(hashPrompt('sys', 'user')).not.toBe(fnv1aHex('sysuser'));
	});

	it('B3: one extra character on either field changes the hash', () => {
		const base = hashPrompt('Return JSON only.', '{"lang":"pt"}');
		expect(hashPrompt('Return JSON only.!', '{"lang":"pt"}')).not.toBe(base);
		expect(hashPrompt('Return JSON only.', '{"lang":"pt"}!')).not.toBe(base);
		expect(hashPrompt('', '')).not.toBe(hashPrompt('a', ''));
		expect(hashPrompt('', '')).not.toBe(hashPrompt('', 'a'));
	});
});
