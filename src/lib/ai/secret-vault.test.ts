import { describe, expect, it } from 'vitest';
import type { AiConnection } from '$lib/domain/ai-connection';
import {
	SECRET_STORAGE_KEY,
	SESSION_SECRET_REF,
	connectionMissingApiKey,
	hydrateConnection,
	publicConnection,
	readSessionSecret,
	writeSessionSecret
} from './secret-vault';

function memoryStore(initial: Record<string, string> = {}) {
	const data = { ...initial };
	return {
		getItem(key: string) {
			return data[key] ?? null;
		},
		setItem(key: string, value: string) {
			data[key] = value;
		},
		removeItem(key: string) {
			delete data[key];
		},
		snapshot: () => ({ ...data })
	};
}

describe('secret vault', () => {
	it('strips apiKey from durable public connection', () => {
		const publicConn = publicConnection({
			kind: 'api',
			provider: 'openai',
			apiKey: 'sk-secret',
			model: 'gpt-4.1-mini',
			status: 'ready'
		});
		expect(publicConn.apiKey).toBeUndefined();
		expect(publicConn.secretRef).toBe(SESSION_SECRET_REF);
		expect(publicConn.provider).toBe('openai');
	});

	it('hydrates from session secret', () => {
		const store = memoryStore({ [SECRET_STORAGE_KEY]: 'sk-live' });
		const hydrated = hydrateConnection(
			{
				kind: 'api',
				provider: 'gemini',
				model: 'gemini-flash-latest',
				status: 'ready',
				secretRef: SESSION_SECRET_REF
			},
			store
		);
		expect(hydrated.apiKey).toBe('sk-live');
	});

	it('migrates legacy localStorage apiKey into session', () => {
		const store = memoryStore();
		let durable: AiConnection | undefined;
		const hydrated = hydrateConnection(
			{
				kind: 'api',
				provider: 'openai',
				apiKey: 'sk-legacy',
				model: 'gpt-4.1-mini',
				status: 'ready'
			},
			store,
			(pub) => {
				durable = pub;
			}
		);
		expect(hydrated.apiKey).toBe('sk-legacy');
		expect(readSessionSecret(store)).toBe('sk-legacy');
		expect(durable?.apiKey).toBeUndefined();
		expect(durable?.secretRef).toBe(SESSION_SECRET_REF);
	});

	it('detects missing session key on ready API connections', () => {
		expect(
			connectionMissingApiKey({
				kind: 'api',
				provider: 'gemini',
				model: 'gemini-flash-latest',
				status: 'ready',
				secretRef: SESSION_SECRET_REF
			})
		).toBe(true);
		expect(
			connectionMissingApiKey({
				kind: 'api',
				provider: 'gemini',
				apiKey: 'sk',
				model: 'gemini-flash-latest',
				status: 'ready'
			})
		).toBe(false);
		expect(
			connectionMissingApiKey({
				kind: 'local',
				provider: 'ollama',
				model: 'llama3.2',
				status: 'ready'
			})
		).toBe(false);
	});

	it('writeSessionSecret clears empty keys', () => {
		const store = memoryStore({ [SECRET_STORAGE_KEY]: 'x' });
		writeSessionSecret(store, '  ');
		expect(readSessionSecret(store)).toBeUndefined();
	});

	it('desktop store caches secrets and reports keychain ref', async () => {
		const { KEYCHAIN_SECRET_REF, preferredSecretRef, createDesktopSecretStore } =
			await import('./secret-vault');
		const store = createDesktopSecretStore();
		writeSessionSecret(store, 'sk-desktop');
		expect(readSessionSecret(store)).toBe('sk-desktop');
		expect(preferredSecretRef({ __INTRO_DESKTOP__: true })).toBe(KEYCHAIN_SECRET_REF);
		store.seedFromKeychain('sk-from-os');
		expect(readSessionSecret(store)).toBe('sk-from-os');
	});
});
