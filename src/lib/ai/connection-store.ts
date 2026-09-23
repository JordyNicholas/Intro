import { browser } from '$app/environment';
import { STORAGE_KEY, type AiConnection } from '$lib/domain/ai-connection';
import { mirrorSync } from '$lib/db/mirror-client';
import {
	clearSessionSecret,
	connectionMissingApiKey,
	hydrateConnection,
	publicConnection,
	writeSessionSecret
} from './secret-vault';

export { connectionMissingApiKey } from './secret-vault';

export function loadConnection(): AiConnection | null {
	if (!browser) return null;
	try {
		const raw = localStorage.getItem(STORAGE_KEY);
		if (!raw) return null;
		const persisted = JSON.parse(raw) as AiConnection;
		return hydrateConnection(persisted, sessionStorage, (publicConn) => {
			localStorage.setItem(STORAGE_KEY, JSON.stringify(publicConn));
		});
	} catch {
		return null;
	}
}

export function saveConnection(connection: AiConnection): void {
	if (!browser) return;
	if (connection.kind === 'api' && connection.provider !== 'noop') {
		writeSessionSecret(sessionStorage, connection.apiKey);
	} else {
		clearSessionSecret(sessionStorage);
	}
	const pub = publicConnection(connection);
	localStorage.setItem(STORAGE_KEY, JSON.stringify(pub));
	mirrorSync({ connectionPublic: pub });
}

export function clearConnection(): void {
	if (!browser) return;
	localStorage.removeItem(STORAGE_KEY);
	clearSessionSecret(sessionStorage);
	mirrorSync({ connectionPublic: null });
}

/** Ready or manual — user already completed AI setup for this browser. */
export function hasConfiguredConnection(connection: AiConnection | null): boolean {
	if (!connection) return false;
	return connection.status === 'ready' || connection.status === 'manual';
}

/** Brand / home target: stay in studio when a session connection exists. */
export function studioHomeHref(connection: AiConnection | null): string {
	return hasConfiguredConnection(connection) ? '/app' : '/';
}

export function connectionLabel(connection: AiConnection | null): string {
	if (!connection || connection.status === 'needs_setup') return 'Needs setup';
	if (connection.kind === 'manual' || connection.status === 'manual') return 'Manual only';
	const model = connection.model ? ` · ${connection.model}` : '';
	const base = `Connected · ${connection.provider}${model}`;
	if (connectionMissingApiKey(connection)) {
		return `${base} · re-enter key`;
	}
	return base;
}
