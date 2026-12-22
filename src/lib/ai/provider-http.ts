/** HTTP providers are explicitly configured destinations, separate from public URL intake. */
export function redactProviderSecret(value: string, secret?: string): string {
	if (!secret) return value;
	const variants = [secret, JSON.stringify(secret).slice(1, -1)];
	try {
		const encoded = encodeURIComponent(secret);
		variants.push(
			encoded,
			encoded.replace(/%[0-9A-F]{2}/g, (part) => part.toLowerCase())
		);
		variants.push(new URLSearchParams({ key: secret }).toString().slice(4));
	} catch {
		// A malformed Unicode credential still has a literal representation.
	}
	for (const candidate of [...new Set(variants)].sort((a, b) => b.length - a.length)) {
		if (candidate) value = value.split(candidate).join('[redacted]');
	}
	return value;
}

export function validApiBaseUrl(value: unknown, secret?: string): boolean {
	if (value === undefined || value === '') return true;
	if (typeof value !== 'string') return false;
	const trimmed = value.trim();
	if (!trimmed) return true;
	// Do not let URL parsing silently reinterpret a different destination.
	if (!/^https?:\/\/[^/]/i.test(trimmed) || /[\s\\?#]/u.test(trimmed)) return false;
	try {
		const url = new URL(trimmed);
		if (
			!['http:', 'https:'].includes(url.protocol) ||
			!url.hostname ||
			url.username ||
			url.password
		)
			return false;
		// Authentication material belongs in the header, never a supplied path.
		return (
			!secret ||
			(redactProviderSecret(url.pathname, secret) === url.pathname &&
				redactProviderSecret(decodeURIComponent(url.pathname), secret) ===
					decodeURIComponent(url.pathname))
		);
	} catch {
		return false;
	}
}

export function providerBase(value: string | undefined, fallback: string, secret?: string): string {
	if (!validApiBaseUrl(value, secret)) {
		throw Object.assign(
			new Error('Use an HTTP(S) provider URL without credentials, query parameters or a fragment.'),
			{
				code: 'invalid_url'
			}
		);
	}
	return (value?.trim() || fallback).replace(/\/+$/, '');
}

/** A redirect is not authorization to change the destination of a private prompt or API key. */
export async function fetchProvider(
	url: string,
	init: RequestInit,
	label: string
): Promise<Response> {
	try {
		const response = await fetch(url, { ...init, redirect: 'error' });
		if (!response.ok) {
			// Errors use HTTP status only. Do not buffer or expose echoed request data.
			void response.body?.cancel().catch(() => {});
		}
		if (response.redirected || (response.status >= 300 && response.status < 400))
			throw new Error('Unexpected redirect');
		return response;
	} catch (error) {
		if (error instanceof Error && error.name === 'AbortError') throw error;
		// Network/runtime exceptions can include request URLs or headers.
		throw Object.assign(
			new Error(`${label} unreachable. Check the configured endpoint; redirects are not followed.`),
			{
				code: 'unreachable'
			}
		);
	}
}

/** Parsing exceptions can embed excerpts of the provider body; retain only a stable error. */
export async function readProviderJson<T>(response: Response, label: string): Promise<T> {
	try {
		const value: unknown = await response.json();
		if (!value || typeof value !== 'object' || Array.isArray(value))
			throw new Error('Invalid envelope');
		return value as T;
	} catch (error) {
		if (error instanceof Error && error.name === 'AbortError') throw error;
		throw Object.assign(new Error(`${label} returned an invalid JSON response.`), {
			code: 'schema_invalid'
		});
	}
}
