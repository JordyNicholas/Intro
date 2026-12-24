import { describe, expect, it, vi } from 'vitest';
import type { AiConnection } from '$lib/domain/ai-connection';
import { STORAGE_KEY } from '$lib/domain/ai-connection';
import {
	CREDENTIAL_OWNER_KEY,
	DESKTOP_SECRET_CACHE_KEY,
	SCOPED_SESSION_KEY,
	SECRET_STORAGE_KEY,
	SESSION_SECRET_REF,
	KEYCHAIN_SECRET_REF,
	connectionMissingApiKey,
	createCredentialVault,
	publicConnection
} from './secret-vault';

function memoryStore(initial: Record<string, string> = {}) {
	const data = { ...initial };
	return {
		getItem: (key: string) => data[key] ?? null,
		setItem: (key: string, value: string) => {
			data[key] = value;
		},
		removeItem: (key: string) => {
			delete data[key];
		},
		snapshot: () => ({ ...data })
	};
}
const api: AiConnection = {
	kind: 'api',
	provider: 'openai',
	model: 'fixture-model',
	status: 'ready'
};
const manual: AiConnection = { kind: 'manual', provider: 'manual', status: 'manual' };
const cli: AiConnection = { kind: 'cli', provider: 'cursor-cli', model: 'auto', status: 'ready' };
const key = 'fixture-only-secret';
const second = 'fixture-only-second';
const oldStorage = (connection: AiConnection = api) =>
	memoryStore({ [STORAGE_KEY]: JSON.stringify(connection) });

function nativeKeychain(initial: string | null = null) {
	let value = initial;
	const invoke = vi.fn(async (command: string, args?: Record<string, unknown>) => {
		if (command === 'keychain_set') {
			value = String(args?.secret);
			return null;
		}
		if (command === 'keychain_get') return value;
		if (command === 'keychain_delete') {
			value = null;
			return null;
		}
		throw new Error('unexpected fixture command');
	});
	return { invoke, get: () => value };
}

describe('connection credential vault', () => {
	it('projects only public connection fields; no unknown or native owner material enters sync metadata', () => {
		const publicConn = publicConnection({
			...api,
			apiKey: key,
			secretRef: 'keychain',
			unexpected: { secret: key }
		} as AiConnection);
		expect(publicConn).toEqual({ ...api, secretRef: SESSION_SECRET_REF });
		expect(JSON.stringify(publicConn)).not.toContain(key);
		expect(publicConnection({ ...cli, apiKey: key, baseUrl: 'https://example.com' })).toEqual(cli);
	});

	it('keeps a scoped session key through reload but not another owner or fresh session', () => {
		const durable = memoryStore(),
			session = memoryStore();
		const vault = createCredentialVault({ durable, session });
		vault.save({ ...api, apiKey: key });
		expect(vault.load()?.apiKey).toBe(key);
		expect(JSON.stringify(durable.snapshot())).not.toContain(key);
		expect(createCredentialVault({ durable, session }).load()?.apiKey).toBe(key);
		expect(
			connectionMissingApiKey(createCredentialVault({ durable, session: memoryStore() }).load())
		).toBe(true);
		// Another tab switched the connection to the same provider with a different endpoint.
		const other = createCredentialVault({ durable, session: memoryStore() });
		other.save({ ...api, baseUrl: 'https://api.fixture.example/v1', apiKey: second });
		expect(vault.load()?.apiKey).toBeUndefined();
		expect(other.load()?.apiKey).toBe(second);
	});

	it('allows a model change without automatically replacing the current owned key', () => {
		const durable = memoryStore(),
			session = memoryStore();
		const vault = createCredentialVault({ durable, session });
		vault.save({ ...api, apiKey: key });
		durable.setItem(STORAGE_KEY, JSON.stringify({ ...api, model: 'fixture-replacement' }));
		expect(vault.load()).toMatchObject({ model: 'fixture-replacement', apiKey: key });
		durable.setItem(STORAGE_KEY, JSON.stringify({ ...api, provider: 'openrouter' }));
		expect(vault.load()?.apiKey).toBeUndefined();
	});

	it('moves a legacy browser-session key to the scoped session with no durable copy', () => {
		const durable = oldStorage(),
			session = memoryStore({ [SECRET_STORAGE_KEY]: key });
		const vault = createCredentialVault({ durable, session });
		expect(vault.load()?.apiKey).toBe(key);
		expect(session.getItem(SECRET_STORAGE_KEY)).toBeNull();
		expect(session.getItem(SCOPED_SESSION_KEY)).toContain(key);
		expect(JSON.stringify(durable.snapshot())).not.toContain(key);
	});

	it('migrates an embedded legacy local key to the exact existing owner', () => {
		const durable = oldStorage({ ...api, apiKey: key }),
			session = memoryStore();
		const vault = createCredentialVault({ durable, session });
		expect(vault.load()?.apiKey).toBe(key);
		expect(JSON.stringify(durable.snapshot())).not.toContain(key);
		expect(JSON.parse(durable.getItem(STORAGE_KEY)!)).toEqual({ ...api, secretRef: 'session' });
	});

	it('migrates the desktop cache to session during unavailable OS storage, and requests a key after restart', async () => {
		const durable = oldStorage({ ...api, secretRef: 'keychain' }),
			session = memoryStore();
		durable.setItem(DESKTOP_SECRET_CACHE_KEY, key);
		const unavailable = vi.fn(async () => {
			throw new Error('OS IPC unavailable');
		});
		const vault = createCredentialVault({
			durable,
			session,
			desktop: true,
			invoke: () => unavailable
		});
		expect(vault.load()?.apiKey).toBe(key);
		await vault.settled();
		expect(vault.load()?.secretRef).toBe(SESSION_SECRET_REF);
		expect(JSON.stringify(durable.snapshot())).not.toContain(key);
		expect(createCredentialVault({ durable, session, desktop: true }).load()?.apiKey).toBe(key);
		const restarted = createCredentialVault({
			durable,
			session: memoryStore(),
			desktop: true,
			invoke: () => unavailable
		});
		await restarted.warm();
		expect(connectionMissingApiKey(restarted.load())).toBe(true);
	});

	it('recovers a successful native migration only when the envelope belongs to the current local owner', async () => {
		const durable = oldStorage({ ...api, secretRef: 'keychain' }),
			session = memoryStore();
		durable.setItem(DESKTOP_SECRET_CACHE_KEY, key);
		const native = nativeKeychain();
		const vault = createCredentialVault({
			durable,
			session,
			desktop: true,
			invoke: () => native.invoke
		});
		expect(vault.load()?.apiKey).toBe(key);
		await vault.settled();
		expect(vault.load()?.secretRef).toBe(KEYCHAIN_SECRET_REF);
		expect(JSON.stringify(durable.snapshot())).not.toContain(key);
		const restarted = createCredentialVault({
			durable,
			session: memoryStore(),
			desktop: true,
			invoke: () => native.invoke
		});
		await restarted.warm();
		expect(restarted.load()?.apiKey).toBe(key);
		expect(native.invoke).toHaveBeenCalledWith('keychain_get', {
			service: 'intro.ai',
			account: 'api-key'
		});
	});

	it('ignores legacy unscoped native entries without a verified owner and conflicting legacy candidates', async () => {
		const durable = oldStorage({ ...api, secretRef: 'keychain' }),
			session = memoryStore();
		const native = nativeKeychain(key);
		const vault = createCredentialVault({
			durable,
			session,
			desktop: true,
			invoke: () => native.invoke
		});
		await vault.warm();
		expect(vault.load()?.apiKey).toBeUndefined();
		expect(native.invoke).not.toHaveBeenCalled();
		const otherDurable = oldStorage({ ...api, secretRef: 'keychain' });
		otherDurable.setItem(DESKTOP_SECRET_CACHE_KEY, key);
		const other = createCredentialVault({
			durable: otherDurable,
			session: memoryStore({ [SECRET_STORAGE_KEY]: second }),
			desktop: true
		});
		expect(other.load()?.apiKey).toBeUndefined();
		expect(otherDurable.getItem(DESKTOP_SECRET_CACHE_KEY)).toBeNull();
	});

	it.each([manual, cli])(
		'revokes old API credentials when switching to $kind even if native deletion fails',
		async (next) => {
			const durable = memoryStore(),
				session = memoryStore(),
				native = nativeKeychain();
			const failingDelete = vi.fn(async (command: string, args?: Record<string, unknown>) => {
				if (command === 'keychain_delete') throw new Error('fixture denied');
				return native.invoke(command, args);
			});
			const vault = createCredentialVault({
				durable,
				session,
				desktop: true,
				invoke: () => failingDelete
			});
			vault.save({ ...api, apiKey: key });
			await vault.settled();
			expect(native.get()).toContain(key);
			vault.save(next);
			await vault.settled();
			expect(native.get()).toContain(key);
			expect(vault.load()?.apiKey).toBeUndefined();
			expect(JSON.parse(durable.getItem(CREDENTIAL_OWNER_KEY)!)).toMatchObject({
				storage: 'revoked',
				scope: null
			});
			// A metadata restore of the former provider cannot revive the previous OS record.
			durable.setItem(STORAGE_KEY, JSON.stringify(api));
			const reopened = createCredentialVault({
				durable,
				session: memoryStore(),
				desktop: true,
				invoke: () => failingDelete
			});
			await reopened.warm();
			expect(reopened.load()?.apiKey).toBeUndefined();
		}
	);

	it('retries a transient native delete and clears the nonsecret pending marker only after acknowledgement', async () => {
		const durable = memoryStore(),
			session = memoryStore(),
			native = nativeKeychain();
		let attempts = 0;
		const invoke = vi.fn(async (command: string, args?: Record<string, unknown>) => {
			if (command === 'keychain_delete' && ++attempts === 1) throw new Error('transient bridge');
			return native.invoke(command, args);
		});
		const vault = createCredentialVault({ durable, session, desktop: true, invoke: () => invoke });
		vault.save({ ...api, apiKey: key });
		await vault.settled();
		vault.save(manual);
		expect(vault.load()?.apiKey).toBeUndefined();
		expect(JSON.parse(durable.getItem(CREDENTIAL_OWNER_KEY)!)).toMatchObject({
			pendingDelete: true
		});
		await vault.settled();
		expect(attempts).toBe(2);
		expect(native.get()).toBeNull();
		expect(JSON.parse(durable.getItem(CREDENTIAL_OWNER_KEY)!)).not.toHaveProperty('pendingDelete');
	});

	it('retries explicit unfinished deletion on restart without reviving an old key or allowing mirror-only deletion', async () => {
		const durable = memoryStore(),
			session = memoryStore(),
			native = nativeKeychain();
		const unavailable = vi.fn(async (command: string, args?: Record<string, unknown>) => {
			if (command === 'keychain_delete') throw new Error('unavailable');
			return native.invoke(command, args);
		});
		const vault = createCredentialVault({
			durable,
			session,
			desktop: true,
			invoke: () => unavailable
		});
		vault.save({ ...api, apiKey: key });
		await vault.settled();
		vault.clear();
		await vault.settled();
		expect(native.get()).toContain(key);
		vault.discardForMirror();
		durable.setItem(STORAGE_KEY, JSON.stringify(api));
		const restarted = createCredentialVault({
			durable,
			session: memoryStore(),
			desktop: true,
			invoke: () => native.invoke
		});
		await restarted.warm();
		expect(restarted.load()?.apiKey).toBeUndefined();
		expect(native.get()).toBeNull();
		expect(JSON.parse(durable.getItem(CREDENTIAL_OWNER_KEY)!)).not.toHaveProperty('pendingDelete');
	});

	it('does not retry a revoked owner after a new API key replaces it', async () => {
		const durable = memoryStore(),
			session = memoryStore(),
			native = nativeKeychain();
		let failed!: () => void;
		const firstDelete = new Promise<void>((resolve) => {
			failed = resolve;
		});
		let attempts = 0;
		const invoke = vi.fn(async (command: string, args?: Record<string, unknown>) => {
			if (command === 'keychain_delete') {
				attempts++;
				failed();
				throw new Error('transient bridge');
			}
			return native.invoke(command, args);
		});
		const vault = createCredentialVault({ durable, session, desktop: true, invoke: () => invoke });
		vault.save({ ...api, apiKey: key });
		await vault.settled();
		vault.save(manual);
		await firstDelete;
		vault.save({ ...api, provider: 'openrouter', apiKey: second });
		await vault.settled();
		expect(attempts).toBe(1);
		expect(vault.load()?.apiKey).toBe(second);
		expect(native.get()).toContain(second);
	});

	it('cannot rehydrate a native read that was pending when the user clears or replaces the key', async () => {
		const durable = memoryStore(),
			session = memoryStore(),
			native = nativeKeychain();
		const first = createCredentialVault({
			durable,
			session,
			desktop: true,
			invoke: () => native.invoke
		});
		first.save({ ...api, apiKey: key });
		await first.settled();
		let release!: (value: unknown) => void;
		let started!: () => void;
		const startedRead = new Promise<void>((resolve) => {
			started = resolve;
		});
		const late = vi.fn((command: string, args?: Record<string, unknown>) => {
			if (command === 'keychain_get')
				return new Promise((resolve) => {
					release = resolve;
					started();
				});
			return native.invoke(command, args);
		});
		const reopened = createCredentialVault({
			durable,
			session: memoryStore(),
			desktop: true,
			invoke: () => late
		});
		const warming = reopened.warm();
		await startedRead;
		const prior = native.get();
		reopened.clear();
		reopened.save({ ...api, provider: 'openrouter', apiKey: second });
		release(prior);
		await warming;
		await reopened.settled();
		expect(reopened.load()).toMatchObject({ provider: 'openrouter', apiKey: second });
		expect(JSON.stringify(durable.snapshot())).not.toContain(key);
	});

	it('serializes writes/deletion and suppresses acknowledgements for owners replaced during a native set', async () => {
		const durable = memoryStore(),
			session = memoryStore(),
			native = nativeKeychain();
		let release!: () => void;
		let started!: () => void;
		const startedWrite = new Promise<void>((resolve) => {
			started = resolve;
		});
		let firstWrite = true;
		const delayed = vi.fn(async (command: string, args?: Record<string, unknown>) => {
			if (command === 'keychain_set' && firstWrite) {
				firstWrite = false;
				await new Promise<void>((resolve) => {
					release = resolve;
					started();
				});
			}
			return native.invoke(command, args);
		});
		const vault = createCredentialVault({ durable, session, desktop: true, invoke: () => delayed });
		vault.save({ ...api, apiKey: key });
		await startedWrite;
		vault.clear();
		vault.save({ ...api, provider: 'openrouter', apiKey: second });
		release();
		await vault.settled();
		expect(vault.load()).toMatchObject({
			provider: 'openrouter',
			apiKey: second,
			secretRef: KEYCHAIN_SECRET_REF
		});
		expect(native.get()).toContain(second);
		expect(native.get()).not.toContain(key);
	});

	it('never promotes stale native writes over a different local owner across contexts', async () => {
		const durable = memoryStore(),
			native = nativeKeychain();
		let release!: () => void;
		let start!: () => void;
		const started = new Promise<void>((resolve) => {
			start = resolve;
		});
		const delayed = vi.fn(async (command: string, args?: Record<string, unknown>) => {
			if (command === 'keychain_set') {
				await new Promise<void>((resolve) => {
					release = resolve;
					start();
				});
			}
			return native.invoke(command, args);
		});
		const a = createCredentialVault({
			durable,
			session: memoryStore(),
			desktop: true,
			invoke: () => delayed
		});
		a.save({ ...api, apiKey: key });
		await started;
		const b = createCredentialVault({
			durable,
			session: memoryStore(),
			desktop: true,
			invoke: () => native.invoke
		});
		b.save({ ...api, provider: 'openrouter', apiKey: second });
		await b.settled();
		release();
		await a.settled();
		expect(b.load()?.apiKey).toBe(second);
		expect(a.load()?.apiKey).toBeUndefined();
		const restarted = createCredentialVault({
			durable,
			session: memoryStore(),
			desktop: true,
			invoke: () => native.invoke
		});
		await restarted.warm();
		expect(restarted.load()?.apiKey).toBeUndefined();
	});

	it('discarding ownership on mirror restore cannot inherit a previous key', async () => {
		const durable = memoryStore(),
			session = memoryStore(),
			native = nativeKeychain();
		const vault = createCredentialVault({
			durable,
			session,
			desktop: true,
			invoke: () => native.invoke
		});
		vault.save({ ...api, apiKey: key });
		await vault.settled();
		durable.removeItem(STORAGE_KEY);
		vault.discardForMirror();
		durable.setItem(STORAGE_KEY, JSON.stringify(api));
		await vault.warm();
		expect(vault.load()?.apiKey).toBeUndefined();
	});

	it('keeps a current memory-only key when session storage is restricted without creating a durable secret', () => {
		const durable = memoryStore();
		const session = {
			getItem: () => {
				throw new Error('restricted');
			},
			setItem: () => {
				throw new Error('restricted');
			},
			removeItem: () => {
				throw new Error('restricted');
			}
		};
		const vault = createCredentialVault({ durable, session, desktop: true });
		vault.save({ ...api, apiKey: key });
		expect(vault.load()?.apiKey).toBe(key);
		expect(JSON.stringify(durable.snapshot())).not.toContain(key);
		expect(
			createCredentialVault({ durable, session, desktop: true }).load()?.apiKey
		).toBeUndefined();
	});

	it('does not redirect a legacy key associated with an invalid API URL to a default destination', () => {
		const durable = oldStorage({
				...api,
				baseUrl: 'https://user:fixture@example.com/v1',
				apiKey: key
			}),
			session = memoryStore();
		const vault = createCredentialVault({ durable, session });
		expect(vault.load()).toMatchObject({ status: 'needs_setup' });
		expect(vault.load()?.apiKey).toBeUndefined();
		expect(JSON.stringify(durable.snapshot())).not.toContain(key);
		expect(JSON.stringify(durable.snapshot())).not.toContain('user:fixture');
	});
});

it('discards invalid API configuration instead of persisting credentials in its base URL', () => {
	const durable = memoryStore(),
		session = memoryStore();
	const vault = createCredentialVault({ durable, session });
	const pub = vault.save({
		...api,
		baseUrl: 'https://fixture.example/v1?token=fixture-url-secret',
		apiKey: key
	});
	expect(pub.status).toBe('needs_setup');
	expect(pub.baseUrl).toBeUndefined();
	expect(vault.load()?.apiKey).toBeUndefined();
	expect(JSON.stringify(durable.snapshot())).not.toContain('fixture-url-secret');
});

it('preserves a new in-memory key when a prior session record exists but the next session write fails', () => {
	const durable = memoryStore(),
		storage = memoryStore();
	let denyWrite = false;
	const session = {
		...storage,
		setItem: (key: string, value: string) => {
			if (denyWrite) throw new Error('fixture quota');
			storage.setItem(key, value);
		}
	};
	const vault = createCredentialVault({ durable, session });
	vault.save({ ...api, apiKey: key });
	denyWrite = true;
	vault.save({ ...api, apiKey: second });
	expect(vault.load()?.apiKey).toBe(second);
	expect(JSON.stringify(durable.snapshot())).not.toContain(second);
});

it('keeps older Manual-only sessions configured without a provider field and discards any legacy secret', () => {
	const durable = memoryStore({
		[STORAGE_KEY]: JSON.stringify({ kind: 'manual', status: 'manual', apiKey: key }),
		[DESKTOP_SECRET_CACHE_KEY]: key
	});
	const session = memoryStore({ [SECRET_STORAGE_KEY]: key });
	const vault = createCredentialVault({ durable, session });
	expect(vault.load()).toEqual(manual);
	expect(JSON.parse(durable.getItem(STORAGE_KEY)!)).toEqual(manual);
	expect(JSON.stringify(durable.snapshot())).not.toContain(key);
	expect(JSON.stringify(session.snapshot())).not.toContain(key);
});

it('does not guess a missing provider for a legacy API connection', () => {
	const durable = memoryStore({
		[STORAGE_KEY]: JSON.stringify({ kind: 'api', status: 'ready', apiKey: key }),
		[DESKTOP_SECRET_CACHE_KEY]: key
	});
	const session = memoryStore({ [SECRET_STORAGE_KEY]: key });
	const vault = createCredentialVault({ durable, session });
	expect(vault.load()).toBeNull();
	expect(JSON.stringify(durable.snapshot())).not.toContain(key);
	expect(JSON.stringify(session.snapshot())).not.toContain(key);
});
