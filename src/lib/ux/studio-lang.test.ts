import { describe, expect, it } from 'vitest';
import {
	isStudioLang,
	loadStudioLang,
	saveStudioLang,
	STUDIO_LANG_STORAGE_KEY
} from './studio-lang';

describe('studio-lang', () => {
	it('accepts en and pt only', () => {
		expect(isStudioLang('en')).toBe(true);
		expect(isStudioLang('pt')).toBe(true);
		expect(isStudioLang('fr')).toBe(false);
		expect(isStudioLang(null)).toBe(false);
	});

	it('defaults to en without browser storage', () => {
		expect(loadStudioLang()).toBe('en');
	});

	it('exposes a stable storage key', () => {
		expect(STUDIO_LANG_STORAGE_KEY).toBe('intro-studio-lang-v1');
	});

	it('save is a no-op outside the browser', () => {
		expect(() => saveStudioLang('pt')).not.toThrow();
	});
});
