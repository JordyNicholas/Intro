import { expect, it, vi } from 'vitest';
import { createApplication, emptyJobTarget } from '$lib/domain/application';
import { emptyProfile, PROFILE_STORAGE_KEY } from '$lib/domain/profile';
import { STUDIO_LANG_STORAGE_KEY } from '$lib/ux/studio-lang';
import { profileStorageKey } from './slots';
import { clearProfile, loadApplicationProfile, loadProfile, saveProfile } from './store';

vi.mock('$app/environment', () => ({ browser: true }));
vi.mock('$lib/db/mirror-client', () => ({ mirrorSync: vi.fn() }));

it('opens only the selected profile and keeps an application pinned after switching or clearing', () => {
	const english = emptyProfile({ id: 'english' });
	const portuguese = emptyProfile({ id: 'portuguese' });
	const legacy = emptyProfile({ id: 'legacy' });
	const data = new Map<string, string>([
		[STUDIO_LANG_STORAGE_KEY, 'en'],
		[PROFILE_STORAGE_KEY, JSON.stringify(legacy)]
	]);
	vi.stubGlobal('localStorage', {
		getItem: (key: string) => data.get(key) ?? null,
		setItem: (key: string, value: string) => data.set(key, value)
	});
	try {
		expect(loadProfile()).toBeNull();
		saveProfile(english);
		data.set(STUDIO_LANG_STORAGE_KEY, 'pt');
		expect(loadProfile()).toBeNull();
		saveProfile(portuguese);
		expect(loadProfile()?.id).toBe(portuguese.id);
		const app = createApplication({
			job: emptyJobTarget({ jobTitle: 'Example role' }),
			outputs: ['cv'],
			profileId: english.id,
			lang: 'pt'
		});
		expect(loadApplicationProfile(app)?.id).toBe(english.id);
		expect(loadApplicationProfile({ ...app, profileId: legacy.id })?.id).toBe(legacy.id);
		clearProfile('en');
		expect(loadApplicationProfile(app)).toBeNull();
		expect(loadProfile()?.id).toBe(portuguese.id);
		expect(data.get(profileStorageKey('en'))).toBe('null');
		expect(data.get(PROFILE_STORAGE_KEY)).toBe(JSON.stringify(legacy));
	} finally {
		vi.unstubAllGlobals();
	}
});
