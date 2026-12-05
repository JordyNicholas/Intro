import type { CountryCode } from 'svelte-tel-input/types';
import { parse } from 'svelte-tel-input/utils';

export type ProfilePhoneResult = { value: string; country: CountryCode | null; verified: boolean };

/**
 * The toolkit formatter intentionally caps excess digits and ignores extension
 * characters for its editing widget. For CV contact data, only accept a
 * formatting change when we can account for every digit in the text.
 */
export function formatProfilePhone(raw: string, country: CountryCode | null): ProfilePhoneResult {
	const text = raw.trim();
	const unchanged = { value: raw, country, verified: text === '' };
	if (!text || text.length > 80 || !/^\+?[\d\s().-]+$/.test(text)) return unchanged;

	const international = text.startsWith('+');
	if (!international && !country) return unchanged;

	try {
		const parsed = parse(text, international ? null : country);
		if (!parsed.isValid || !parsed.e164 || !parsed.formatInternational) return unchanged;
		const digits = text.replace(/\D/g, '');
		const nationalDigits = parsed.formatNational?.replace(/\D/g, '');
		const matches = international
			? digits === parsed.e164.slice(1)
			: digits === parsed.nationalNumber || digits === nationalDigits;
		if (!matches) return unchanged;

		return {
			value: parsed.formatInternational,
			country: parsed.countryCode ?? country,
			verified: true
		};
	} catch {
		// An optional phone number remains usable, including unusual local formats.
		return unchanged;
	}
}
