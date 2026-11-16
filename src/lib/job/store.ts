import { browser } from '$app/environment';
import {
	APPLICATIONS_STORAGE_KEY,
	parseApplicationRecords,
	type Application
} from '$lib/domain/application';
import { mirrorSync } from '$lib/db/mirror-client';

function readAll(): Application[] {
	if (!browser) return [];
	try {
		const raw = localStorage.getItem(APPLICATIONS_STORAGE_KEY);
		if (!raw) return [];
		return parseApplicationRecords(JSON.parse(raw) as unknown);
	} catch {
		return [];
	}
}

function writeAll(apps: Application[]) {
	if (!browser) return;
	localStorage.setItem(APPLICATIONS_STORAGE_KEY, JSON.stringify(apps));
	mirrorSync({ applications: apps });
}

export function listApplications(): Application[] {
	return readAll().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function getApplication(id: string): Application | null {
	return readAll().find((a) => a.id === id) ?? null;
}

export function saveApplication(app: Application): void {
	const all = readAll().filter((a) => a.id !== app.id);
	all.push({ ...app, updatedAt: new Date().toISOString() });
	writeAll(all);
}

export function deleteApplication(id: string): void {
	writeAll(readAll().filter((a) => a.id !== id));
}
