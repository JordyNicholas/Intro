import { browser } from '$app/environment';
import * as v from 'valibot';
import {
	APPLICATIONS_STORAGE_KEY,
	ApplicationSchema,
	type Application
} from '$lib/domain/application';
import { mirrorSync } from '$lib/db/mirror-client';

function readAll(): Application[] {
	if (!browser) return [];
	try {
		const raw = localStorage.getItem(APPLICATIONS_STORAGE_KEY);
		if (!raw) return [];
		const parsed = JSON.parse(raw) as unknown;
		if (!Array.isArray(parsed)) return [];
		return parsed
			.map((item) => {
				try {
					return v.parse(ApplicationSchema, item);
				} catch {
					return null;
				}
			})
			.filter((x): x is Application => x !== null);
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
