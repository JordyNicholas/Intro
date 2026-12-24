import { expect, test, type Page } from '@playwright/test';
import { STORAGE_KEY } from '../src/lib/domain/ai-connection';
import { AXE_SAMPLE_APP_ID, axeManualStudioDraftState } from '../src/lib/testing/axe-routes';
import {
	CREDENTIAL_OWNER_KEY,
	DESKTOP_SECRET_CACHE_KEY,
	SCOPED_SESSION_KEY
} from '../src/lib/ai/secret-vault';

const fixtureKey = 'fixture-not-a-real-key';
const metadata = {
	kind: 'api',
	provider: 'openai',
	model: 'fixture-model',
	status: 'ready',
	secretRef: 'keychain'
};

async function desktop(page: Page, seed: boolean) {
	await page.addInitScript(
		({ seed, metadata, key, storage, cache, owner }) => {
			Object.defineProperty(window, '__INTRO_DESKTOP__', { value: true, configurable: true });
			localStorage.setItem('intro-studio-lang-v1', 'en');
			if (seed && !localStorage.getItem(owner)) {
				localStorage.setItem(storage, JSON.stringify(metadata));
				localStorage.setItem(cache, key);
			}
		},
		{
			seed,
			metadata,
			key: fixtureKey,
			storage: STORAGE_KEY,
			cache: DESKTOP_SECRET_CACHE_KEY,
			owner: CREDENTIAL_OWNER_KEY
		}
	);
}

async function noDurableKey(page: Page) {
	return page.evaluate(
		({ cache, key }) => ({
			hasLegacy: localStorage.getItem(cache) !== null,
			containsKey: Object.values(localStorage).some((value) => value.includes(key))
		}),
		{ cache: DESKTOP_SECRET_CACHE_KEY, key: fixtureKey }
	);
}

test('desktop session migration preserves the current session without a durable plaintext key', async ({
	page,
	context
}) => {
	await desktop(page, true);
	await page.goto('/setup/ai', { waitUntil: 'networkidle' });
	await expect(page.getByRole('heading', { name: 'Already connected' })).toBeVisible();
	expect(await noDurableKey(page)).toEqual({ hasLegacy: false, containsKey: false });
	await page.reload({ waitUntil: 'networkidle' });
	await expect(page.getByRole('heading', { name: 'Already connected' })).toBeVisible();
	const fresh = await context.newPage();
	await desktop(fresh, false);
	await fresh.goto('/setup/ai', { waitUntil: 'networkidle' });
	await expect(fresh.getByText('Session key needed', { exact: true })).toBeVisible();
	await expect(fresh.getByLabel('API key', { exact: true })).toHaveValue('');
	expect(await noDurableKey(fresh)).toEqual({ hasLegacy: false, containsKey: false });
});

test('a synthetic OS keychain can restore the matching owner and is revoked on switching to Manual', async ({
	page,
	context
}) => {
	let nativeRecord: string | null = null;
	let deleteAttempts = 0;
	async function attachNative(target: Page, seed: boolean, waitForKey?: Promise<void>) {
		await target.exposeFunction(
			'fixtureNativeInvoke',
			async (command: string, args?: Record<string, unknown>) => {
				if (command === 'keychain_set') {
					nativeRecord = String(args?.secret);
					return null;
				}
				if (command === 'keychain_get') {
					await waitForKey;
					return nativeRecord;
				}
				if (command === 'keychain_delete') {
					if (++deleteAttempts === 1) throw new Error('Fixture transient native failure');
					nativeRecord = null;
					return null;
				}
				throw new Error('Unexpected fixture invocation');
			}
		);
		await target.addInitScript(() => {
			Object.defineProperty(window, '__TAURI_INTERNALS__', {
				value: {
					invoke: (command: string, args?: Record<string, unknown>) =>
						(
							window as unknown as {
								fixtureNativeInvoke: (
									command: string,
									args?: Record<string, unknown>
								) => Promise<unknown>;
							}
						).fixtureNativeInvoke(command, args)
				},
				configurable: true
			});
		});
		await desktop(target, seed);
	}
	await attachNative(page, true);
	await page.goto('/setup/ai', { waitUntil: 'networkidle' });
	await expect(page.getByRole('heading', { name: 'Already connected' })).toBeVisible();
	await expect
		.poll(() =>
			page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).storage, CREDENTIAL_OWNER_KEY)
		)
		.toBe('keychain');
	expect(await noDurableKey(page)).toEqual({ hasLegacy: false, containsKey: false });
	const reopened = await context.newPage();
	let release!: () => void;
	const held = new Promise<void>((resolve) => {
		release = resolve;
	});
	await attachNative(reopened, false, held);
	const savedWork = axeManualStudioDraftState('light');
	delete savedWork[STORAGE_KEY];
	await reopened.addInitScript((state) => {
		for (const [key, value] of Object.entries(state)) localStorage.setItem(key, value);
	}, savedWork);
	try {
		await reopened.goto(`/app/applications/${AXE_SAMPLE_APP_ID}`, {
			waitUntil: 'domcontentloaded'
		});
		await expect(
			reopened.getByText('You can edit and export saved documents without AI.', { exact: false })
		).toBeVisible();
		await expect(reopened.getByRole('link', { name: 'Re-enter key', exact: true })).toBeVisible();
		await expect(reopened.locator('#cv-draft-pane .tiptap')).toContainText('Jane Doe');
	} finally {
		release();
	}
	await expect(
		reopened.getByRole('link', { name: 'Change connection', exact: true })
	).toBeVisible();
	await expect(
		reopened.getByText('You can edit and export saved documents without AI.', { exact: false })
	).toHaveCount(0);
	await reopened.goto('/setup/ai', { waitUntil: 'networkidle' });
	await expect(reopened.getByRole('heading', { name: 'Already connected' })).toBeVisible();
	await reopened.getByRole('button', { name: 'Change connection', exact: true }).click();
	await reopened.getByRole('button', { name: /Manual only/ }).click();
	reopened.once('dialog', (dialog) => dialog.accept());
	await reopened.getByRole('button', { name: 'Enter studio' }).click();
	await expect(reopened).toHaveURL(/\/app$/);
	await expect.poll(() => nativeRecord).toBeNull();
	expect(deleteAttempts).toBe(2);
	expect(await noDurableKey(reopened)).toEqual({ hasLegacy: false, containsKey: false });
	expect(
		await reopened.evaluate((key) => sessionStorage.getItem(key), SCOPED_SESSION_KEY)
	).toBeNull();
});

test('changing provider on the setup form cannot reuse the previously entered key or API base URL', async ({
	page
}) => {
	await page.addInitScript(() => localStorage.setItem('intro-studio-lang-v1', 'en'));
	await page.goto('/setup/ai', { waitUntil: 'networkidle' });
	await page.getByRole('button', { name: /^API Gemini/ }).click();
	await page.getByRole('button', { name: 'OpenAI', exact: true }).click();
	await page.getByLabel('API key', { exact: true }).fill(fixtureKey);
	await page.getByLabel('Base URL (optional)').fill('https://api.fixture.example/v1');
	await page.getByRole('button', { name: 'Back', exact: true }).click();
	await page.getByRole('button', { name: 'OpenRouter', exact: true }).click();
	await expect(page.getByLabel('API key', { exact: true })).toHaveValue('');
	await expect(page.getByLabel('Base URL (optional)')).toHaveValue('');
});
