import { DEFAULT_API_BASE_URLS, STORAGE_KEY, type AiConnection } from '$lib/domain/ai-connection';
import { readDesktopCapabilities } from '$lib/desktop/capabilities';
import { validApiBaseUrl } from './provider-http';
export { validApiBaseUrl } from './provider-http';

/** Legacy plaintext stores: read only for a one-time migration of an existing connection. */
export const SECRET_STORAGE_KEY = 'intro-ai-secret-v1';
export const DESKTOP_SECRET_CACHE_KEY = 'intro-ai-secret-desktop-v1';
export const SCOPED_SESSION_KEY = 'intro-ai-secret-session-v2';
/** Local metadata only: no key, and never included in synced connection metadata. */
export const CREDENTIAL_OWNER_KEY = 'intro-ai-credential-owner-v2';

export const SESSION_SECRET_REF = 'session';
export const KEYCHAIN_SECRET_REF = 'keychain';
const KEYCHAIN_SERVICE = 'intro.ai';
const KEYCHAIN_ACCOUNT = 'api-key';

export type SecretStore = {
	getItem(key: string): string | null;
	setItem(key: string, value: string): void;
	removeItem(key: string): void;
};

type TauriInvoke = (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;
type KeyRecord = { id: string; scope: string; key: string };
type Owner = {
	id: string;
	scope: string | null;
	storage: 'session' | 'keychain' | 'revoked';
	pendingDelete?: boolean;
};

function text(value: unknown): string | undefined {
	return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

/** Only these explicitly public fields are permitted in durable/synced metadata. */
export function publicConnection(connection: AiConnection): AiConnection {
	const next: AiConnection = {
		kind: connection.kind,
		provider: connection.provider,
		status: connection.status
	};
	if (typeof connection.model === 'string') next.model = connection.model;
	if (typeof connection.testedAt === 'string') next.testedAt = connection.testedAt;
	if (connection.kind === 'api' && connection.provider !== 'noop') {
		if (validApiBaseUrl(connection.baseUrl, connection.apiKey)) {
			if (text(connection.baseUrl)) next.baseUrl = text(connection.baseUrl);
		} else {
			// An invalid legacy destination must not fall back to another service
			// with the previous key, or retain embedded URL credentials.
			next.status = 'needs_setup';
		}
		next.secretRef = SESSION_SECRET_REF;
	} else if (connection.kind === 'local' && typeof connection.endpoint === 'string') {
		if (validApiBaseUrl(connection.endpoint)) next.endpoint = connection.endpoint;
		else next.status = 'needs_setup';
	} else if (connection.kind === 'cli') {
		if (typeof connection.binaryPath === 'string') next.binaryPath = connection.binaryPath;
		if (typeof connection.allowExternal === 'boolean')
			next.allowExternal = connection.allowExternal;
	}
	return next;
}

export function isConnectionMetadata(value: unknown): value is AiConnection {
	if (!value || typeof value !== 'object') return false;
	const conn = value as AiConnection;
	return (
		['api', 'local', 'cli', 'manual'].includes(conn.kind) &&
		typeof conn.provider === 'string' &&
		['ready', 'manual', 'needs_setup'].includes(conn.status)
	);
}

/** Old Manual-only sessions did not always include a provider. They own no API credential. */
export function compatibleConnectionMetadata(value: unknown): AiConnection | null {
	if (isConnectionMetadata(value)) return value;
	if (value && typeof value === 'object') {
		const legacy = value as Partial<AiConnection>;
		if (legacy.kind === 'manual' && legacy.status === 'manual' && legacy.provider === undefined)
			return { kind: 'manual', status: 'manual', provider: 'manual' };
	}
	return null;
}

function readMetadata(raw: string | null): AiConnection | null {
	if (!raw) return null;
	return compatibleConnectionMetadata(JSON.parse(raw));
}

/** Model changes do not change key ownership; provider or destination changes do. */
function credentialScope(conn: AiConnection | null): string | null {
	if (!conn || conn.kind !== 'api' || conn.provider === 'noop' || conn.status !== 'ready')
		return null;
	const base = text(conn.baseUrl) ?? DEFAULT_API_BASE_URLS[conn.provider];
	if (!base || !validApiBaseUrl(base, conn.apiKey)) return null;
	return JSON.stringify([conn.provider, base]);
}

function parseOwner(raw: string | null): Owner | null {
	try {
		const value = raw ? JSON.parse(raw) : null;
		if (!value || typeof value.id !== 'string' || !value.id) return null;
		if (value.storage === 'revoked' && value.scope === null) return value;
		if (
			(value.storage === 'session' || value.storage === 'keychain') &&
			typeof value.scope === 'string'
		)
			return value;
	} catch {
		/* Invalid owner metadata never authorizes a credential. */
	}
	return null;
}

function parseRecord(raw: unknown): KeyRecord | null {
	try {
		const value = typeof raw === 'string' ? JSON.parse(raw) : null;
		if (value && typeof value.id === 'string' && typeof value.scope === 'string' && text(value.key))
			return { id: value.id, scope: value.scope, key: text(value.key)! };
	} catch {
		/* An unscoped legacy OS key or malformed entry cannot authorize use. */
	}
	return null;
}

function sameOwner(owner: Owner | null, record: KeyRecord | Owner): boolean {
	return !!owner && owner.id === record.id && owner.scope === record.scope;
}

function newId(): string {
	const bytes = crypto.getRandomValues(new Uint8Array(16));
	return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function tauriInvoke(): TauriInvoke | null {
	const g = globalThis as Record<string, unknown>;
	const internals = g.__TAURI_INTERNALS__ as { invoke?: TauriInvoke } | undefined;
	if (typeof internals?.invoke === 'function') return internals.invoke.bind(internals);
	const core = g.__TAURI__ as { invoke?: TauriInvoke } | undefined;
	if (typeof core?.invoke === 'function') return core.invoke.bind(core);
	return null;
}

const keychainArgs = { service: KEYCHAIN_SERVICE, account: KEYCHAIN_ACCOUNT };

export type CredentialVault = ReturnType<typeof createCredentialVault>;

/**
 * One local connection owner. A fresh nonsecret identifier is written before
 * changing a key. The OS entry and session entry must both match the current
 * owner and provider/destination. Late/failed IPC cannot revive an old key.
 */
export function createCredentialVault(options: {
	durable: SecretStore;
	session: SecretStore;
	desktop?: boolean | (() => boolean);
	invoke?: () => TauriInvoke | null;
	id?: () => string;
}) {
	const { durable, session } = options;
	const isDesktop = () =>
		typeof options.desktop === 'function' ? options.desktop() : Boolean(options.desktop);
	const invoke = options.invoke ?? (() => null);
	const id = options.id ?? newId;
	let memory: KeyRecord | null = null;
	let queue: Promise<void> = Promise.resolve();
	let promoting: string | null = null;
	let deleting: string | null = null;

	function owner(): Owner | null {
		return parseOwner(durable.getItem(CREDENTIAL_OWNER_KEY));
	}

	function metadata(): AiConnection | null {
		try {
			return readMetadata(durable.getItem(STORAGE_KEY));
		} catch {
			return null;
		}
	}

	function isCurrent(record: KeyRecord): boolean {
		return sameOwner(owner(), record) && credentialScope(metadata()) === record.scope;
	}

	function clearLegacy() {
		durable.removeItem(DESKTOP_SECRET_CACHE_KEY);
		try {
			session.removeItem(SECRET_STORAGE_KEY);
		} catch {
			/* Storage can be unavailable in a restricted WebView. */
		}
	}

	function writeSession(record: KeyRecord | null) {
		memory = null;
		try {
			if (record) session.setItem(SCOPED_SESSION_KEY, JSON.stringify(record));
			else session.removeItem(SCOPED_SESSION_KEY);
		} catch {
			memory = record;
		}
	}

	function readSession(): KeyRecord | null {
		try {
			return memory ?? parseRecord(session.getItem(SCOPED_SESSION_KEY));
		} catch {
			return memory;
		}
	}

	function enqueue(work: () => Promise<void>): Promise<void> {
		queue = queue
			.catch(() => undefined)
			.then(work)
			.catch(() => undefined);
		return queue;
	}

	function promote(record: KeyRecord): Promise<void> {
		if (!isDesktop() || !invoke() || promoting === record.id) return queue;
		promoting = record.id;
		return enqueue(async () => {
			try {
				if (!isCurrent(record) || owner()?.storage !== 'session') return;
				const native = invoke();
				if (!native) return;
				await native('keychain_set', {
					...keychainArgs,
					secret: JSON.stringify(record)
				});
				// Only a verified acknowledgement for this exact owner permits
				// later native reads. Failed/late writes remain session-only.
				if (isCurrent(record) && owner()?.storage === 'session') {
					durable.setItem(
						CREDENTIAL_OWNER_KEY,
						JSON.stringify({ id: record.id, scope: record.scope, storage: 'keychain' })
					);
				}
			} finally {
				if (promoting === record.id) promoting = null;
			}
		});
	}

	function deleteRevoked(revoked: Owner): Promise<void> {
		if (!isDesktop() || !invoke() || !revoked.pendingDelete || deleting === revoked.id)
			return queue;
		deleting = revoked.id;
		return enqueue(async () => {
			try {
				// The UI can change routes immediately after an explicit revoke.
				// Retry one transient bridge failure, then leave a nonsecret
				// pending marker for the next launch. Never retry a replaced owner.
				for (let attempt = 0; attempt < 2; attempt++) {
					const current = owner();
					if (!sameOwner(current, revoked) || current?.pendingDelete !== true) return;
					const native = invoke();
					if (!native) return;
					try {
						await native('keychain_delete', keychainArgs);
						if (sameOwner(owner(), revoked))
							durable.setItem(
								CREDENTIAL_OWNER_KEY,
								JSON.stringify({ id: revoked.id, scope: null, storage: 'revoked' })
							);
						return;
					} catch {
						if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, 250));
					}
				}
			} finally {
				if (deleting === revoked.id) deleting = null;
			}
		});
	}

	function revoke(deleteNative: boolean) {
		const previous = owner();
		// Preserve a previously explicit, unfinished removal through mirror
		// restoration; the mirror itself cannot request a native delete.
		const revoked: Owner =
			previous?.storage === 'revoked' && previous.pendingDelete === true
				? previous
				: {
						id: id(),
						scope: null,
						storage: 'revoked',
						...(deleteNative && isDesktop() ? { pendingDelete: true } : {})
					};
		// Revoke synchronously before any asynchronous native delete.
		durable.setItem(CREDENTIAL_OWNER_KEY, JSON.stringify(revoked));
		writeSession(null);
		clearLegacy();
		if (deleteNative) void deleteRevoked(revoked);
	}

	function save(connection: AiConnection): AiConnection {
		const pub = publicConnection(connection);
		const scope = credentialScope(pub);
		const key = text(connection.apiKey);
		if (scope && key) {
			const record = { id: id(), scope, key };
			durable.setItem(
				CREDENTIAL_OWNER_KEY,
				JSON.stringify({ id: record.id, scope, storage: 'session' })
			);
			writeSession(record);
			durable.setItem(STORAGE_KEY, JSON.stringify(pub));
			clearLegacy();
			void promote(record);
		} else {
			revoke(true);
			durable.setItem(STORAGE_KEY, JSON.stringify(pub));
		}
		return pub;
	}

	function load(): AiConnection | null {
		const originalRaw = durable.getItem(STORAGE_KEY);
		let persisted: AiConnection | null;
		let original: Record<string, unknown> | null = null;
		try {
			original = originalRaw ? JSON.parse(originalRaw) : null;
			persisted = compatibleConnectionMetadata(original);
		} catch {
			persisted = null;
		}
		if (!persisted) {
			if (originalRaw !== null && durable.getItem(STORAGE_KEY) === originalRaw)
				durable.removeItem(STORAGE_KEY);
			clearLegacy();
			writeSession(null);
			return null;
		}

		const pub = publicConnection(persisted);
		const scope = credentialScope(pub);
		const rawOwner = durable.getItem(CREDENTIAL_OWNER_KEY);
		if (rawOwner === null && scope) {
			// Old builds kept only a single current-connection key. Migrate
			// one unambiguous legacy value only while local metadata exists.
			let legacySession: string | undefined;
			try {
				legacySession = text(session.getItem(SECRET_STORAGE_KEY));
			} catch {
				/* no readable session storage */
			}
			const legacyCache =
				isDesktop() || persisted.secretRef === KEYCHAIN_SECRET_REF
					? text(durable.getItem(DESKTOP_SECRET_CACHE_KEY))
					: undefined;
			const candidates = new Set([legacySession, legacyCache].filter(Boolean));
			const legacy =
				text(persisted.apiKey) ?? (candidates.size === 1 ? [...candidates][0] : undefined);
			if (legacy) {
				save({ ...pub, apiKey: legacy });
			} else {
				revoke(false);
			}
		} else if (rawOwner === null || !owner()) {
			revoke(false);
		}

		// This overwrites old metadata containing an embedded key or
		// unexpected properties even if its credential could not be used.
		const serialized = JSON.stringify(pub);
		const latestRaw = durable.getItem(STORAGE_KEY);
		if (latestRaw !== originalRaw && latestRaw !== serialized) {
			// Another context changed settings. Do not overwrite its metadata
			// or attach this load's key to its newly selected connection.
			const latest = metadata();
			return latest ? publicConnection(latest) : null;
		}
		const identicalFields =
			original !== null &&
			Object.keys(original).length === Object.keys(pub).length &&
			Object.entries(pub).every(
				([field, value]) => Object.hasOwn(original, field) && original![field] === value
			);
		if (latestRaw === originalRaw && !identicalFields) durable.setItem(STORAGE_KEY, serialized);
		clearLegacy();
		const current = owner();
		const record = readSession();
		if (record && (!scope || current?.scope !== scope || !sameOwner(current, record)))
			writeSession(null);
		return scope && record && current && current.scope === scope && sameOwner(current, record)
			? {
					...pub,
					apiKey: record.key,
					secretRef: current.storage === 'keychain' ? KEYCHAIN_SECRET_REF : SESSION_SECRET_REF
				}
			: pub;
	}

	async function warm(): Promise<void> {
		const conn = load();
		const scope = credentialScope(conn);
		const current = owner();
		if (current?.storage === 'revoked' && current.pendingDelete === true) {
			await deleteRevoked(current);
			return;
		}
		if (!isDesktop() || !scope || current?.scope !== scope || !invoke()) return;
		const record = readSession();
		if (record && sameOwner(current, record)) {
			await promote(record);
			return;
		}
		if (current.storage !== 'keychain') return;
		await enqueue(async () => {
			if (!sameOwner(owner(), current) || credentialScope(metadata()) !== scope) return;
			const already = readSession();
			if (already && sameOwner(current, already)) return;
			const native = invoke();
			if (!native) return;
			const fromKeychain = parseRecord(await native('keychain_get', keychainArgs));
			if (fromKeychain && sameOwner(current, fromKeychain) && isCurrent(fromKeychain)) {
				writeSession(fromKeychain);
			}
		});
	}

	return {
		load,
		save,
		clear() {
			revoke(true);
			durable.removeItem(STORAGE_KEY);
		},
		/** Mirror metadata is not permission to revive credentials from an earlier local owner. */
		discardForMirror() {
			revoke(false);
		},
		warm,
		/** Wait for pending native work in controlled tests. */
		settled: () => queue
	};
}

let singleton: CredentialVault | null = null;

function browserSession(): SecretStore {
	try {
		if (typeof sessionStorage !== 'undefined') return sessionStorage;
	} catch {
		/* use memory */
	}
	const values = new Map<string, string>();
	return {
		getItem: (key) => values.get(key) ?? null,
		setItem: (key, value) => {
			values.set(key, value);
		},
		removeItem: (key) => {
			values.delete(key);
		}
	};
}

export function resolveCredentialVault(): CredentialVault {
	singleton ??= createCredentialVault({
		durable: localStorage,
		session: browserSession(),
		desktop: () => readDesktopCapabilities().isDesktop,
		invoke: tauriInvoke
	});
	return singleton;
}

export async function warmSecretVault(): Promise<void> {
	try {
		await resolveCredentialVault().warm();
	} catch {
		/* The saved connection remains visible and can request a fresh key. */
	}
}

/** API connection marked ready but no current, owned key is available. */
export function connectionMissingApiKey(connection: AiConnection | null): boolean {
	if (!connection) return false;
	if (connection.kind !== 'api') return false;
	if (connection.provider === 'noop') return false;
	if (connection.status !== 'ready') return false;
	return !connection.apiKey?.trim();
}
