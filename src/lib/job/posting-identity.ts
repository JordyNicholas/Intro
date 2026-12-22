/**
 * Recognize stable vacancy identifiers only on known job-board detail routes.
 * Unknown URLs remain best effort; titles and tracking params are not identities.
 */
export function postingIdentity(input: string): string | undefined {
	let url: URL;
	try {
		url = new URL(input);
	} catch {
		return undefined;
	}
	if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return undefined;
	const host = url.hostname.toLowerCase();
	const parts = url.pathname.split('/').filter(Boolean);
	const key = (...values: string[]) => values.map((v) => v.toLowerCase()).join(':');
	if (/^(?:job-boards|boards)(?:\.eu)?\.greenhouse\.io$/.test(host)) {
		if (parts.length === 3 && parts[1] === 'jobs' && /^\d+$/.test(parts[2]!))
			return key(host.includes('.eu.') ? 'greenhouse-eu' : 'greenhouse', parts[0]!, parts[2]!);
	}
	if (host === 'jobs.lever.co' || host === 'jobs.eu.lever.co' || host === 'jobs.ashbyhq.com') {
		if (
			parts.length >= 2 &&
			parts.length <= 3 &&
			(parts.length === 2 || parts[2] === 'application' || parts[2] === 'apply') &&
			/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(parts[1]!)
		)
			return key(host, parts[0]!, parts[1]!);
	}
	if (/^[a-z0-9-]+\.wd\d+\.myworkdayjobs\.com$/.test(host)) {
		const at = parts.indexOf('job');
		const id = parts.at(-1)?.match(/_([a-z0-9-]+)$/i)?.[1];
		if (at > 0 && id) return key('workday', host, parts[at - 1]!, id);
	}
	if (
		host === 'careers.deere.com' &&
		parts.length === 3 &&
		parts[0] === 'careers' &&
		parts[1] === 'job' &&
		/^\d+$/.test(parts[2]!)
	)
		return key('deere', parts[2]!);
	if (host === 'www.linkedin.com' || host === 'linkedin.com') {
		const id = parts[2]?.match(/(?:^|-)(\d+)$/)?.[1];
		if (parts.length === 3 && parts[0] === 'jobs' && parts[1] === 'view' && id)
			return key('linkedin', id);
	}
	return undefined;
}

/** Do not interpret an unrelated redirect or listing as the requested detail page. */
export function postingRedirectMismatch(requested: string, final: string): boolean {
	const expected = postingIdentity(requested);
	return expected !== undefined && postingIdentity(final) !== expected;
}
