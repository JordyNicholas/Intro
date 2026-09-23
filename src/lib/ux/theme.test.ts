import { describe, expect, it } from 'vitest';
import { cycleThemePreference, isThemePreference, preferenceLabel, resolveTheme } from './theme';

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
});
