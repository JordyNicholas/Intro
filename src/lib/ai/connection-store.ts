import { browser } from '$app/environment';
import type { AiConnection } from '$lib/domain/ai-connection';
import { mirrorSync } from '$lib/db/mirror-client';
import { connectionMissingApiKey, resolveCredentialVault } from './secret-vault';

export { connectionMissingApiKey } from './secret-vault';

export const AI_CONNECTION_CONTEXT = Symbol('ai-connection');
export type AiConnectionContext = { readonly current: AiConnection | null };

export function loadConnection(): AiConnection | null {
	if (!browser) return null;
	try {
		return resolveCredentialVault().load();
	} catch {
		return null;
	}
}

export function saveConnection(connection: AiConnection): void {
	if (!browser) return;
	const pub = resolveCredentialVault().save(connection);
	mirrorSync({ connectionPublic: pub });
}

export function clearConnection(): void {
	if (!browser) return;
	resolveCredentialVault().clear();
	mirrorSync({ connectionPublic: null });
}

/** Ready or manual — user already completed AI setup for this browser. */
export function hasConfiguredConnection(connection: AiConnection | null): boolean {
	if (!connection) return false;
	return connection.status === 'ready' || connection.status === 'manual';
}

/** Brand / home target: stay in studio when a session connection exists. */
export function studioHomeHref(connection: AiConnection | null, inStudio = false): string {
	return inStudio || hasConfiguredConnection(connection) ? '/app' : '/';
}

export function connectionLabel(connection: AiConnection | null, lang: 'en' | 'pt' = 'en'): string {
	const pt = lang === 'pt';
	if (!connection || connection.status === 'needs_setup') {
		return pt ? 'Precisa de configuração' : 'Needs setup';
	}
	if (connection.kind === 'manual' || connection.status === 'manual') {
		return pt ? 'Somente manual' : 'Manual only';
	}
	const model = connection.model ? ` · ${connection.model}` : '';
	const base = pt
		? `Conectado · ${connection.provider}${model}`
		: `Connected · ${connection.provider}${model}`;
	if (connectionMissingApiKey(connection)) {
		return pt ? `${base} · informe a chave de novo` : `${base} · re-enter key`;
	}
	return base;
}
