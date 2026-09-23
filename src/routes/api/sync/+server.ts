import type { RequestHandler } from './$types';
import { isDbEnabled, loadSyncedState, upsertSyncedState } from '$lib/db/sync';
import type { SyncPrefs } from '$lib/db/sync-prefs';
import type { AiConnection } from '$lib/domain/ai-connection';
import type { Application } from '$lib/domain/application';
import type { Profile } from '$lib/domain/profile';

export const GET: RequestHandler = async ({ url }) => {
	if (!isDbEnabled()) {
		return Response.json(
			{ ok: false, code: 'db_disabled', message: 'Durable sync is off (set INTRO_DATABASE_URL).' },
			{ status: 503 }
		);
	}
	const deviceId = url.searchParams.get('deviceId')?.trim();
	if (!deviceId) {
		return Response.json(
			{ ok: false, code: 'missing_device', message: 'deviceId query param is required.' },
			{ status: 400 }
		);
	}
	const result = await loadSyncedState(deviceId);
	if (!result.ok) {
		return Response.json(result, { status: 503 });
	}
	return Response.json(result);
};

export const PUT: RequestHandler = async ({ request }) => {
	if (!isDbEnabled()) {
		return Response.json(
			{ ok: false, code: 'db_disabled', message: 'Durable sync is off (set INTRO_DATABASE_URL).' },
			{ status: 503 }
		);
	}

	let body: {
		deviceId?: string;
		profile?: Profile | null;
		applications?: Application[] | null;
		connectionPublic?: AiConnection | null;
		prefs?: SyncPrefs | null;
	};
	try {
		body = await request.json();
	} catch {
		return Response.json(
			{ ok: false, code: 'invalid_json', message: 'Body must be JSON.' },
			{ status: 400 }
		);
	}

	const deviceId = body.deviceId?.trim();
	if (!deviceId) {
		return Response.json(
			{ ok: false, code: 'missing_device', message: 'deviceId is required.' },
			{ status: 400 }
		);
	}

	if (body.connectionPublic && 'apiKey' in body.connectionPublic && body.connectionPublic.apiKey) {
		return Response.json(
			{
				ok: false,
				code: 'secret_rejected',
				message: 'API keys must not be synced. Send public connection metadata only.'
			},
			{ status: 400 }
		);
	}

	const result = await upsertSyncedState({
		deviceId,
		profile: body.profile,
		applications: body.applications,
		connectionPublic: body.connectionPublic,
		prefs: body.prefs
	});
	if (!result.ok) {
		return Response.json(result, { status: 503 });
	}
	return Response.json({ ok: true });
};
