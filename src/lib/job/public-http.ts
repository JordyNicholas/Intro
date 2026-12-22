import { lookup } from 'node:dns/promises';
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { BlockList, isIP } from 'node:net';
import { ResponseTooLargeError } from './bounded-response-text';

export class UnsafePublicUrlError extends Error {}
export class PublicProxyUnavailableError extends Error {}

const nonPublic4 = new BlockList();
for (const [address, prefix] of [
	['0.0.0.0', 8],
	['10.0.0.0', 8],
	['100.64.0.0', 10],
	['127.0.0.0', 8],
	['169.254.0.0', 16],
	['172.16.0.0', 12],
	['192.0.0.0', 24],
	['192.0.2.0', 24],
	['192.88.99.0', 24],
	['192.168.0.0', 16],
	['198.18.0.0', 15],
	['198.51.100.0', 24],
	['203.0.113.0', 24],
	['224.0.0.0', 3]
] as const)
	nonPublic4.addSubnet(address, prefix, 'ipv4');

const global6 = new BlockList();
global6.addSubnet('2000::', 3, 'ipv6');
const nonPublic6 = new BlockList();
for (const [address, prefix] of [
	['2001::', 23],
	['2001:db8::', 32],
	['2002::', 16],
	['3fff::', 20]
] as const)
	nonPublic6.addSubnet(address, prefix, 'ipv6');

export function isPublicAddress(address: string): boolean {
	const family = isIP(address);
	if (family === 4) return !nonPublic4.check(address, 'ipv4');
	// Only global unicast; mapped, translated, local and multicast forms are excluded.
	return (
		family === 6 &&
		!address.includes('%') &&
		global6.check(address, 'ipv6') &&
		!nonPublic6.check(address, 'ipv6')
	);
}

function hostname(url: URL): string {
	return url.hostname.replace(/^\[|\]$/g, '');
}

export function validatePublicUrl(input: string): URL {
	let url: URL;
	try {
		url = new URL(input);
	} catch {
		throw new UnsafePublicUrlError();
	}
	if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.port)
		throw new UnsafePublicUrlError();
	const host = hostname(url).toLowerCase().replace(/\.$/, '');
	if (
		!host ||
		(isIP(host)
			? !isPublicAddress(host)
			: !host.includes('.') || /(?:^|\.)(?:localhost|local|internal|home\.arpa)$/.test(host))
	)
		throw new UnsafePublicUrlError();
	url.hash = '';
	return url;
}

type Address = { address: string; family: number };
type Resolve = (host: string) => Promise<Address[]>;
const resolveAll: Resolve = (host) => lookup(host, { all: true, verbatim: true });

async function withAbort<T>(pending: Promise<T>, signal: AbortSignal): Promise<T> {
	signal.throwIfAborted();
	let rejectAbort: () => void = () => {};
	try {
		return await Promise.race([
			pending,
			new Promise<never>((_, reject) => {
				rejectAbort = () => reject(signal.reason);
				signal.addEventListener('abort', rejectAbort, { once: true });
				if (signal.aborted) rejectAbort();
			})
		]);
	} finally {
		signal.removeEventListener('abort', rejectAbort);
	}
}

async function approvedAddress(url: URL, signal: AbortSignal, resolve: Resolve): Promise<string> {
	signal.throwIfAborted();
	const host = hostname(url);
	if (isIP(host)) return host;
	const addresses = await withAbort(resolve(host), signal);
	if (!addresses.length) throw new Error('No DNS address');
	if (
		addresses.some(({ address, family }) => isIP(address) !== family || !isPublicAddress(address))
	)
		throw new UnsafePublicUrlError();
	// Choose a single vetted numeric address: the socket must not resolve the hostname again.
	return (addresses.find(({ family }) => family === 4) ?? addresses[0]!).address;
}

type ReadOptions = {
	signal: AbortSignal;
	maxBytes: number;
	accept: string;
	sameOrigin?: string;
};

/** One GET, no redirects, no connection reuse, no second hostname lookup. */
export function requestPinned(url: URL, address: string, options: ReadOptions): Promise<Response> {
	return new Promise((resolve, reject) => {
		const { signal, maxBytes, accept } = options;
		signal.throwIfAborted();
		const host = hostname(url);
		const secure = url.protocol === 'https:';
		const request = (secure ? httpsRequest : httpRequest)(
			{
				protocol: url.protocol,
				hostname: address,
				port: url.port ? Number(url.port) : secure ? 443 : 80,
				path: url.pathname + url.search,
				method: 'GET',
				agent: false,
				signal,
				...(secure
					? {
							rejectUnauthorized: true,
							...(!isIP(host) ? { servername: host.replace(/\.$/, '') } : {})
						}
					: {}),
				headers: {
					host: url.host,
					'user-agent': 'IntroPublicReader/0.1',
					accept,
					'accept-encoding': 'identity'
				}
			},
			(response) => {
				response.on('error', reject);
				const status = response.statusCode ?? 502;
				const headers = new Headers();
				try {
					for (const key of ['location', 'content-encoding', 'content-type']) {
						const value = response.headers[key];
						if (typeof value === 'string') headers.set(key, value);
					}
				} catch (error) {
					response.destroy();
					reject(error);
					return;
				}
				if (status < 200 || status > 599) {
					response.destroy();
					reject(new Error('Invalid HTTP status'));
					return;
				}
				if (status >= 300 || status === 204 || status === 205) {
					resolve(new Response(null, { status, headers }));
					response.destroy();
					return;
				}
				const encoding = headers.get('content-encoding');
				if (encoding && encoding.toLowerCase() !== 'identity') {
					response.destroy();
					reject(new Error('Unexpected response encoding'));
					return;
				}
				const chunks: Buffer[] = [];
				let bytes = 0;
				response.on('aborted', () => reject(new Error('Incomplete response')));
				response.on('close', () => {
					if (!response.complete) reject(new Error('Incomplete response'));
				});
				response.on('data', (chunk: Buffer) => {
					bytes += chunk.length;
					if (bytes > maxBytes) {
						reject(new ResponseTooLargeError());
						response.destroy();
						return;
					}
					chunks.push(chunk);
				});
				response.on('end', () => {
					try {
						resolve(new Response(new Uint8Array(Buffer.concat(chunks)), { status, headers }));
					} catch (error) {
						reject(error);
					}
				});
			}
		);
		request.on('error', reject);
		request.end();
	});
}

type Connect = typeof requestPinned;
const redirects = new Set([301, 302, 303, 307, 308]);

/** Dependency injection is internal to the reader and its fixtures, never a request option. */
export function createPublicReader(resolve: Resolve, connect: Connect) {
	return async (input: string, options: ReadOptions): Promise<Response> => {
		let url = validatePublicUrl(input);
		const visited = new Set<string>();
		for (let hop = 0; hop <= 4; hop++) {
			options.signal.throwIfAborted();
			if ((options.sameOrigin && url.origin !== options.sameOrigin) || visited.has(url.href))
				throw new UnsafePublicUrlError();
			visited.add(url.href);
			const address = await approvedAddress(url, options.signal, resolve);
			options.signal.throwIfAborted();
			const response = await connect(url, address, options);
			if (!redirects.has(response.status)) {
				Object.defineProperty(response, 'url', { value: url.href });
				return response;
			}
			await response.body?.cancel().catch(() => undefined);
			const location = response.headers.get('location');
			if (!location || hop === 4) throw new UnsafePublicUrlError();
			let next: URL;
			try {
				next = validatePublicUrl(new URL(location, url).href);
			} catch {
				throw new UnsafePublicUrlError();
			}
			if (url.protocol === 'https:' && next.protocol !== 'https:') throw new UnsafePublicUrlError();
			url = next;
		}
		throw new UnsafePublicUrlError();
	};
}

const directRead = createPublicReader(resolveAll, requestPinned);

export function publicFetch(input: string, options: ReadOptions): Promise<Response> {
	validatePublicUrl(input);
	// Arbitrary URLs need a verified destination. A generic proxy may resolve
	// independently; don't silently use direct networking to evade its policy.
	if (
		['HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY', 'http_proxy', 'https_proxy', 'all_proxy'].some(
			(key) => Boolean(process.env[key])
		)
	)
		throw new PublicProxyUnavailableError();
	return directRead(input, options);
}
