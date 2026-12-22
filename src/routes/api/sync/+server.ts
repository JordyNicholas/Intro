import * as v from 'valibot';
import { ProfileSchema } from '$lib/domain/profile';
import { loadMirroredProfiles, saveMirroredProfiles } from '$lib/db/profile-slots';
import type { ProfileSlots } from '$lib/profile/slots';
import { ensureSchema, getDb } from '$lib/db/client';
import type { RequestHandler } from './$types';
import { isDbEnabled, loadSyncedState, upsertSyncedState } from '$lib/db/sync';
import type { SyncPrefs } from '$lib/db/sync-prefs';
import { compatibleConnectionMetadata } from '$lib/ai/secret-vault';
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
	return Response.json({ ...result, profiles: await loadMirroredProfiles(deviceId) });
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
		profiles?: ProfileSlots;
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

	if (
		body.connectionPublic !== undefined &&
		body.connectionPublic !== null &&
		!compatibleConnectionMetadata(body.connectionPublic)
	) {
		return Response.json(
			{
				ok: false,
				code: 'invalid_connection_metadata',
				message: 'Provide valid public connection metadata.'
			},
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

	if (body.profiles !== undefined) {
		const checked = v.safeParse(
			v.strictObject({
				en: v.optional(v.nullable(ProfileSchema)),
				pt: v.optional(v.nullable(ProfileSchema))
			}),
			body.profiles
		);
		if (!checked.success) {
			return Response.json({ ok: false, code: 'invalid_profile_slots' }, { status: 400 });
		}
		if (!getDb()) {
			return Response.json({ ok: false, code: 'db_open_failed' }, { status: 503 });
		}
		// Ensure the additive table exists without touching the legacy profile.
		await ensureSchema();
		await saveMirroredProfiles(deviceId, checked.output);
		if (
			body.profile === undefined &&
			body.applications === undefined &&
			body.connectionPublic === undefined &&
			body.prefs === undefined
		) {
			return Response.json({ ok: true });
		}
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
