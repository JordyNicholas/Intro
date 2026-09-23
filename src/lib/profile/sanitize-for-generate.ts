import type { Profile } from '$lib/domain/profile';
import { sanitizeBullets } from '$lib/text/bullets';

/**
 * Light cleanup before CV/letter generate — rejoins wrap fragments and drops junk
 * bullets without inventing content.
 */
export function sanitizeProfileForGenerate(profile: Profile): Profile {
	const cleanExp = (items: Profile['experience']) =>
		items.map((e) => ({
			...e,
			bullets: sanitizeBullets(e.bullets)
		}));

	return {
		...profile,
		experience: cleanExp(profile.experience),
		leadership: profile.leadership ? cleanExp(profile.leadership) : profile.leadership
	};
}
