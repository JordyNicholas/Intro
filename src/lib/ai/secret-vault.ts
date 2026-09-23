import type { AiConnection } from '$lib/domain/ai-connection';
import { readDesktopCapabilities } from '$lib/desktop/capabilities';

/** sessionStorage key for the ephemeral API key (never localStorage in browser). */
export const SECRET_STORAGE_KEY = 'intro-ai-secret-v1';

/** Durable desktop cache when OS keychain IPC is warming / unavailable. */
export const DESKTOP_SECRET_CACHE_KEY = 'intro-ai-secret-desktop-v1';

/** Value written to `AiConnection.secretRef` when the key lives in sessionStorage. */
export const SESSION_SECRET_REF = 'session';

/** Value written when the key is managed by the desktop keychain adapter. */
export const KEYCHAIN_SECRET_REF = 'keychain';

const KEYCHAIN_SERVICE = 'intro.ai';
const KEYCHAIN_ACCOUNT = 'api-key';

export type SecretStore = {
	getItem(key: string): string | null;
	setItem(key: string, value: string): void;
	removeItem(key: string): void;
};

function readDesktopFlag(
	globalThisLike: Record<string, unknown> = globalThis as Record<string, unknown>
): boolean {
	return readDesktopCapabilities(globalThisLike).isDesktop;
}

export function preferredSecretRef(
	globalThisLike: Record<string, unknown> = globalThis as Record<string, unknown>
): string {
	return readDesktopFlag(globalThisLike) ? KEYCHAIN_SECRET_REF : SESSION_SECRET_REF;
}

/** Strip secret material for durable persistence. */
export function publicConnection(connection: AiConnection): AiConnection {
	const { apiKey: _apiKey, ...rest } = connection;
	const next: AiConnection = { ...rest };
	if (connection.kind === 'api' && connection.provider !== 'noop') {
		next.secretRef = connection.secretRef ?? preferredSecretRef();
	} else {
		delete next.secretRef;
	}
	return next;
}

export function writeSessionSecret(store: SecretStore, apiKey: string | undefined): void {
	const trimmed = apiKey?.trim();
	if (trimmed) {
		store.setItem(SECRET_STORAGE_KEY, trimmed);
	} else {
		store.removeItem(SECRET_STORAGE_KEY);
	}
}

export function readSessionSecret(store: SecretStore): string | undefined {
	const value = store.getItem(SECRET_STORAGE_KEY)?.trim();
	return value || undefined;
}

export function clearSessionSecret(store: SecretStore): void {
	store.removeItem(SECRET_STORAGE_KEY);
}

type TauriInvoke = (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;

function tauriInvoke(): TauriInvoke | null {
	const g = globalThis as Record<string, unknown>;
	const internals = g.__TAURI_INTERNALS__ as { invoke?: TauriInvoke } | undefined;
	if (typeof internals?.invoke === 'function') return internals.invoke.bind(internals);
	const core = g.__TAURI__ as { invoke?: TauriInvoke } | undefined;
	if (typeof core?.invoke === 'function') return core.invoke.bind(core);
	return null;
}

async function keychainGet(): Promise<string | undefined> {
	const invoke = tauriInvoke();
	if (!invoke) return undefined;
	try {
		const value = await invoke('keychain_get', {
			service: KEYCHAIN_SERVICE,
			account: KEYCHAIN_ACCOUNT
		});
		return typeof value === 'string' && value.trim() ? value.trim() : undefined;
	} catch {
		return undefined;
	}
}

async function keychainSet(secret: string): Promise<void> {
	const invoke = tauriInvoke();
	if (!invoke) return;
	try {
		await invoke('keychain_set', {
			service: KEYCHAIN_SERVICE,
			account: KEYCHAIN_ACCOUNT,
			secret
		});
	} catch {
		/* fall back to desktop cache only */
	}
}

async function keychainDelete(): Promise<void> {
	const invoke = tauriInvoke();
	if (!invoke) return;
	try {
		await invoke('keychain_delete', {
			service: KEYCHAIN_SERVICE,
			account: KEYCHAIN_ACCOUNT
		});
	} catch {
		/* ignore */
	}
}

/**
 * Desktop secret store: OS keychain via Tauri when available, with a durable
 * localStorage cache so INTRO_DESKTOP=1 without a shell still survives restarts.
 */
export function createDesktopSecretStore(): SecretStore & {
	seedFromKeychain(value: string): void;
} {
	let memory: string | null = null;
	try {
		if (typeof localStorage !== 'undefined') {
			memory = localStorage.getItem(DESKTOP_SECRET_CACHE_KEY);
		}
	} catch {
		memory = null;
	}

	const writeCache = (value: string | null) => {
		memory = value;
		try {
			if (value === null) localStorage.removeItem(DESKTOP_SECRET_CACHE_KEY);
			else localStorage.setItem(DESKTOP_SECRET_CACHE_KEY, value);
		} catch {
			/* ignore quota */
		}
	};

	return {
		getItem(key: string) {
			if (key !== SECRET_STORAGE_KEY) return null;
			return memory;
		},
		setItem(key: string, value: string) {
			if (key !== SECRET_STORAGE_KEY) return;
			writeCache(value);
			void keychainSet(value);
		},
		removeItem(key: string) {
			if (key !== SECRET_STORAGE_KEY) return;
			writeCache(null);
			void keychainDelete();
		},
		seedFromKeychain(value: string) {
			writeCache(value);
		}
	};
}

let desktopStoreSingleton: (SecretStore & { seedFromKeychain(value: string): void }) | null = null;

/** Resolve the active secret store for this runtime. */
export function resolveSecretStore(
	globalThisLike: Record<string, unknown> = globalThis as Record<string, unknown>
): SecretStore {
	if (readDesktopFlag(globalThisLike)) {
		desktopStoreSingleton ??= createDesktopSecretStore();
		return desktopStoreSingleton;
	}
	if (typeof sessionStorage !== 'undefined') {
		return sessionStorage;
	}
	// Tests / non-DOM
	const data: Record<string, string> = {};
	return {
		getItem: (k) => data[k] ?? null,
		setItem: (k, v) => {
			data[k] = v;
		},
		removeItem: (k) => {
			delete data[k];
		}
	};
}

/**
 * Pull OS keychain into the desktop cache when Tauri is present.
 * No-op in the browser session vault.
 */
export async function warmSecretVault(): Promise<void> {
	if (!readDesktopFlag(globalThis as Record<string, unknown>)) return;
	const fromKeychain = await keychainGet();
	if (!fromKeychain) return;
	const store = resolveSecretStore() as SecretStore & {
		seedFromKeychain?: (value: string) => void;
	};
	if (typeof store.seedFromKeychain === 'function') {
		store.seedFromKeychain(fromKeychain);
	}
}

/**
 * Merge durable public connection with session/keychain secret.
 * Migrates legacy blobs that still embed `apiKey` in durable storage.
 */
export function hydrateConnection(
	persisted: AiConnection,
	secretStore: SecretStore,
	durableWrite?: (publicConn: AiConnection) => void
): AiConnection {
	const legacyKey = persisted.apiKey?.trim();
	if (legacyKey) {
		writeSessionSecret(secretStore, legacyKey);
		const migrated = publicConnection({
			...persisted,
			apiKey: legacyKey,
			secretRef: preferredSecretRef()
		});
		durableWrite?.(migrated);
		return { ...migrated, apiKey: legacyKey };
	}

	const sessionKey = readSessionSecret(secretStore);
	if (sessionKey) {
		const pub = publicConnection(persisted);
		return {
			...pub,
			apiKey: sessionKey,
			secretRef: pub.secretRef ?? preferredSecretRef()
		};
	}

	return publicConnection(persisted);
}

/** API connection marked ready but session key was cleared (new tab / browser restart). */
export function connectionMissingApiKey(connection: AiConnection | null): boolean {
	if (!connection) return false;
	if (connection.kind !== 'api') return false;
	if (connection.provider === 'noop') return false;
	if (connection.status !== 'ready') return false;
	return !connection.apiKey?.trim();
}
