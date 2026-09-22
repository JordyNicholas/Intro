import { browser } from '$app/environment';
import {
	STORAGE_KEY,
	type AiConnection
} from '$lib/domain/ai-connection';

export function loadConnection(): AiConnection | null {
	if (!browser) return null;
	try {
		const raw = localStorage.getItem(STORAGE_KEY);
		if (!raw) return null;
		return JSON.parse(raw) as AiConnection;
	} catch {
		return null;
	}
}

export function saveConnection(connection: AiConnection): void {
	if (!browser) return;
	localStorage.setItem(STORAGE_KEY, JSON.stringify(connection));
}

export function clearConnection(): void {
	if (!browser) return;
	localStorage.removeItem(STORAGE_KEY);
}

export function connectionLabel(connection: AiConnection | null): string {
	if (!connection || connection.status === 'needs_setup') return 'Needs setup';
	if (connection.kind === 'manual' || connection.status === 'manual') return 'Manual only';
	const model = connection.model ? ` · ${connection.model}` : '';
	return `Connected · ${connection.provider}${model}`;
}
