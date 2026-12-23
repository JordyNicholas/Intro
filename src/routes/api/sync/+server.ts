import * as v from 'valibot';
import { ProfileSchema } from '$lib/domain/profile';
import { ApplicationSchema } from '$lib/domain/application';
import { TemplateSchema } from '$lib/domain/template';
import { loadMirroredProfiles, saveMirroredProfiles } from '$lib/db/profile-slots';
import { ensureSchema, getDb } from '$lib/db/client';
import type { RequestHandler } from './$types';
import { isDbEnabled, loadSyncedState, upsertSyncedState } from '$lib/db/sync';
import { compatibleConnectionMetadata, publicConnection } from '$lib/ai/secret-vault';
import {
	localMirrorRequest,
	readSyncBody,
	SyncBodyError,
	validDeviceId
} from '$lib/db/sync-boundary';

const payloadSchema = v.strictObject({
	deviceId: v.pipe(
		v.string(),
		v.check((value: string) => validDeviceId(value))
	),
	profile: v.optional(v.nullable(ProfileSchema)),
	profiles: v.optional(
		v.strictObject({
			en: v.optional(v.nullable(ProfileSchema)),
			pt: v.optional(v.nullable(ProfileSchema))
		})
	),
	applications: v.optional(v.nullable(v.array(ApplicationSchema))),
	connectionPublic: v.optional(v.nullable(v.unknown())),
	prefs: v.optional(
		v.nullable(
			v.strictObject({
				preferredCvTemplateId: v.optional(v.nullable(v.string())),
				preferredLetterTemplateId: v.optional(v.nullable(v.string())),
				customBlank: v.optional(v.nullable(TemplateSchema)),
				uploadedTemplate: v.optional(v.nullable(TemplateSchema))
			})
		)
	)
});

function reply(body: unknown, status = 200): Response {
	return Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
}
function failure(code: string, status: number): Response {
	return reply({ ok: false, code }, status);
}

export const GET: RequestHandler = async ({ request, url, getClientAddress }) => {
	if (!localMirrorRequest(request, url, getClientAddress)) return failure('local_only', 403);
	if (!isDbEnabled()) return failure('db_disabled', 503);
	const deviceId = url.searchParams.get('deviceId');
	if (!validDeviceId(deviceId)) return failure('invalid_device', 400);
	try {
		const result = await loadSyncedState(deviceId);
		if (!result.ok) return failure('db_unavailable', 503);
		return reply({ ...result, profiles: await loadMirroredProfiles(deviceId) });
	} catch {
		return failure('db_unavailable', 503);
	}
};

export const PUT: RequestHandler = async ({ request, url, getClientAddress }) => {
	if (!localMirrorRequest(request, url, getClientAddress)) return failure('local_only', 403);
	if (!isDbEnabled()) return failure('db_disabled', 503);
	try {
		const raw = await readSyncBody(request);
		const checked = v.safeParse(payloadSchema, raw);
		if (!checked.success) return failure('invalid_payload', 400);
		const body = checked.output;
		const metadata = body.connectionPublic;
		if (metadata && typeof metadata === 'object' && 'apiKey' in metadata)
			return failure('secret_rejected', 400);
		const compatible = compatibleConnectionMetadata(metadata);
		if (metadata !== undefined && metadata !== null && !compatible)
			return failure('invalid_connection_metadata', 400);
		// Validate the entire request before writing any bucket.
		if (body.profiles !== undefined) {
			if (!getDb()) return failure('db_unavailable', 503);
			await ensureSchema();
			await saveMirroredProfiles(body.deviceId, body.profiles);
			if (
				body.profile === undefined &&
				body.applications === undefined &&
				metadata === undefined &&
				body.prefs === undefined
			)
				return reply({ ok: true });
		}
		const result = await upsertSyncedState({
			deviceId: body.deviceId,
			profile: body.profile,
			applications: body.applications,
			connectionPublic:
				metadata === undefined ? undefined : compatible ? publicConnection(compatible) : null,
			prefs: body.prefs
		});
		return result.ok ? reply({ ok: true }) : failure('db_unavailable', 503);
	} catch (error) {
		if (error instanceof SyncBodyError) return failure(error.code, error.status);
		return failure('db_unavailable', 503);
	}
};
