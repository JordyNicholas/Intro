import type { AiConnection } from '$lib/domain/ai-connection';

/** sessionStorage key for the ephemeral API key (never localStorage). */
export const SECRET_STORAGE_KEY = 'intro-ai-secret-v1';

/** Value written to `AiConnection.secretRef` when the key lives in sessionStorage. */
export const SESSION_SECRET_REF = 'session';

export type SecretStore = {
	getItem(key: string): string | null;
	setItem(key: string, value: string): void;
	removeItem(key: string): void;
};

/** Strip secret material for durable persistence. */
export function publicConnection(connection: AiConnection): AiConnection {
	const { apiKey: _apiKey, ...rest } = connection;
	const next: AiConnection = { ...rest };
	if (connection.kind === 'api' && connection.provider !== 'noop') {
		next.secretRef = connection.secretRef ?? SESSION_SECRET_REF;
	} else {
		delete next.secretRef;
	}
	return next;
}

export function writeSessionSecret(
	store: SecretStore,
	apiKey: string | undefined
): void {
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

/**
 * Merge durable public connection with session secret.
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
			secretRef: SESSION_SECRET_REF
		});
		durableWrite?.(migrated);
		return { ...migrated, apiKey: legacyKey };
	}

	const sessionKey = readSessionSecret(secretStore);
	if (sessionKey) {
		return {
			...publicConnection(persisted),
			apiKey: sessionKey,
			secretRef: SESSION_SECRET_REF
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
