import { isIP } from 'node:net';

export const SYNC_BODY_LIMIT = 32 * 1024 * 1024;
const SYNC_BODY_TIMEOUT = 15_000;
const MAX_CHUNKS = 65_536;

function loopbackHost(host: string): boolean {
	return host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
}

function loopbackPeer(address: string): boolean {
	return (
		address === '::1' ||
		address === '::ffff:127.0.0.1' ||
		(isIP(address) === 4 && address.startsWith('127.'))
	);
}

/** This is a single-user local mirror, not an authenticated network API. */
export function localMirrorRequest(
	request: Request,
	url: URL,
	getClientAddress: () => string
): boolean {
	try {
		if (!loopbackPeer(getClientAddress()) || !loopbackHost(url.hostname)) return false;
		const headers = request.headers;
		if (headers.get('host') !== url.host) return false;
		for (const name of [
			'forwarded',
			'x-forwarded-for',
			'x-forwarded-host',
			'x-forwarded-proto',
			'x-real-ip'
		]) {
			if (headers.has(name)) return false;
		}
		const origin = headers.get('origin');
		const site = headers.get('sec-fetch-site');
		return (
			(origin === null || origin === url.origin) &&
			(site === null || site === 'same-origin' || site === 'none')
		);
	} catch {
		return false;
	}
}

export function validDeviceId(value: unknown): value is string {
	// Preserve existing UUIDs, older dev-timestamp IDs and safe fixture IDs.
	return typeof value === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(value);
}

export class SyncBodyError extends Error {
	constructor(
		readonly code: string,
		readonly status: number
	) {
		super(code);
	}
}

export async function readSyncBody(request: Request): Promise<unknown> {
	const declared = request.headers.get('content-length');
	if (declared !== null && (!/^\d+$/.test(declared) || Number(declared) > SYNC_BODY_LIMIT))
		throw new SyncBodyError('body_too_large', 413);
	if (
		!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') ?? '') ||
		!request.body
	)
		throw new SyncBodyError('invalid_json', 400);
	const reader = request.body.getReader();
	let timer: ReturnType<typeof setTimeout> | undefined;
	let finished = false;
	try {
		const timeout = new Promise<never>((_, reject) => {
			timer = setTimeout(() => reject(new SyncBodyError('body_timeout', 408)), SYNC_BODY_TIMEOUT);
		});
		const decoder = new TextDecoder('utf-8', { fatal: true });
		const parts: string[] = [];
		let bytes = 0;
		for (let chunks = 0; chunks < MAX_CHUNKS; chunks++) {
			const { done, value } = await Promise.race([reader.read(), timeout]);
			if (done) {
				finished = true;
				parts.push(decoder.decode());
				return JSON.parse(parts.join(''));
			}
			bytes += value.byteLength;
			if (bytes > SYNC_BODY_LIMIT) throw new SyncBodyError('body_too_large', 413);
			parts.push(decoder.decode(value, { stream: true }));
		}
		throw new SyncBodyError('body_too_large', 413);
	} catch (error) {
		if (error instanceof SyncBodyError) throw error;
		throw new SyncBodyError('invalid_json', 400);
	} finally {
		clearTimeout(timer);
		if (!finished) void reader.cancel().catch(() => {});
		reader.releaseLock();
	}
}
