import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
	THEME_STORAGE_KEY,
	applyBootTheme,
	cycleThemePreference,
	isThemePreference,
	preferenceLabel,
	resolveTheme
} from './theme';

const root = resolve(import.meta.dirname, '../../..');

describe('theme', () => {
	it('resolves system from OS preference', () => {
		expect(resolveTheme('system', true)).toBe('dark');
		expect(resolveTheme('system', false)).toBe('light');
		expect(resolveTheme('light', true)).toBe('light');
		expect(resolveTheme('dark', false)).toBe('dark');
	});

	it('cycles system → light → dark → system', () => {
		expect(cycleThemePreference('system')).toBe('light');
		expect(cycleThemePreference('light')).toBe('dark');
		expect(cycleThemePreference('dark')).toBe('system');
	});

	it('validates and labels preferences', () => {
		expect(isThemePreference('dark')).toBe(true);
		expect(isThemePreference('neon')).toBe(false);
		expect(preferenceLabel('system')).toBe('System');
		expect(preferenceLabel('light')).toBe('Light');
		expect(preferenceLabel('dark')).toBe('Dark');
	});

	it('sets color-scheme light dark when boot storage throws', () => {
		const rootEl = { dataset: {} as { theme?: string }, style: { colorScheme: '' } };
		applyBootTheme(rootEl, {
			storage: {
				getItem() {
					throw new Error('blocked');
				}
			}
		});
		expect(rootEl.style.colorScheme).toBe('light dark');
		expect(rootEl.dataset.theme).toBeUndefined();
	});

	it('sets color-scheme light dark when matchMedia throws', () => {
		const rootEl = { dataset: {} as { theme?: string }, style: { colorScheme: '' } };
		applyBootTheme(rootEl, {
			storage: { getItem: () => 'system' },
			matchMedia: () => {
				throw new Error('blocked');
			}
		});
		expect(rootEl.style.colorScheme).toBe('light dark');
	});

	it('applies a stored dark preference on the happy path', () => {
		const rootEl = { dataset: {} as { theme?: string }, style: { colorScheme: '' } };
		applyBootTheme(rootEl, {
			storage: { getItem: (key) => (key === THEME_STORAGE_KEY ? 'dark' : null) }
		});
		expect(rootEl.dataset.theme).toBe('dark');
		expect(rootEl.style.colorScheme).toBe('dark');
	});

	it('keeps the inline FOUC catch on color-scheme light dark', () => {
		const html = readFileSync(resolve(root, 'src/app.html'), 'utf8');
		const catchBlock = html.slice(html.indexOf('catch (e)'), html.indexOf('%sveltekit.head%'));
		expect(catchBlock).toContain("document.documentElement.style.colorScheme = 'light dark'");
	});
});
