import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	createPublicReader,
	isPublicAddress,
	publicFetch,
	PublicProxyUnavailableError,
	requestPinned,
	UnsafePublicUrlError,
	validatePublicUrl
} from './public-http';
import { ResponseTooLargeError } from './bounded-response-text';

const approved = { address: '8.8.8.8', family: 4 };
const options = () => ({
	signal: new AbortController().signal,
	maxBytes: 128,
	accept: 'text/html'
});

afterEach(() => {
	vi.unstubAllEnvs();
	vi.useRealTimers();
});

describe('public destination policy', () => {
	it.each([
		'0.0.0.0',
		'10.0.0.1',
		'100.64.0.1',
		'127.0.0.1',
		'169.254.1.1',
		'172.16.0.1',
		'192.168.0.1',
		'192.0.2.1',
		'198.18.0.1',
		'203.0.113.1',
		'224.1.1.1',
		'255.255.255.255',
		'::',
		'::1',
		'::ffff:127.0.0.1',
		'::ffff:8.8.8.8',
		'fc00::1',
		'fe80::1',
		'ff00::1',
		'2001:db8::1',
		'2002::1',
		'3fff::1'
	])('does not classify non-public fixture %s as reachable', (address) => {
		expect(isPublicAddress(address)).toBe(false);
	});

	it.each(['8.8.8.8', '1.1.1.1', '2606:4700::1111'])(
		'classifies globally scoped address %s without making a request',
		(address) => expect(isPublicAddress(address)).toBe(true)
	);

	it.each([
		'http://127.0.0.1/',
		'http://[::1]/',
		'http://localhost/',
		'http://fixture.local/',
		'https://fixture.example:8443/',
		'https://user:pass@fixture.example/',
		'file:///fixture',
		'not a URL'
	])('rejects non-public or unsupported URL shape %s before resolution', async (url) => {
		const resolve = vi.fn(async () => [approved]);
		const connect = vi.fn<typeof requestPinned>();
		await expect(createPublicReader(resolve, connect)(url, options())).rejects.toBeInstanceOf(
			UnsafePublicUrlError
		);
		expect(resolve).not.toHaveBeenCalled();
		expect(connect).not.toHaveBeenCalled();
	});

	it('normalizes fragments without changing the target path or query', () => {
		expect(validatePublicUrl('https://fixture.example/jobs/42?source=site#main').href).toBe(
			'https://fixture.example/jobs/42?source=site'
		);
	});

	it('requires every DNS answer to be public, not just the preferred one', async () => {
		const resolve = vi.fn(async () => [approved, { address: '::ffff:127.0.0.1', family: 6 }]);
		const connect = vi.fn<typeof requestPinned>();
		await expect(
			createPublicReader(resolve, connect)('https://fixture.example/', options())
		).rejects.toBeInstanceOf(UnsafePublicUrlError);
		expect(connect).not.toHaveBeenCalled();
	});

	it('pins the selected numeric address and repeats validation before each redirect', async () => {
		const resolve = vi
			.fn()
			.mockResolvedValueOnce([approved])
			.mockResolvedValueOnce([{ address: '1.1.1.1', family: 4 }]);
		const connect = vi
			.fn<typeof requestPinned>()
			.mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: '/jobs/42' } }))
			.mockResolvedValueOnce(new Response('Job requirements'));
		const read = createPublicReader(resolve, connect);
		const result = await read('https://fixture.example/start', options());
		expect(result.url).toBe('https://fixture.example/jobs/42');
		expect(await result.text()).toBe('Job requirements');
		expect(resolve.mock.calls).toEqual([['fixture.example'], ['fixture.example']]);
		expect(connect.mock.calls.map(([url, address]) => [url.href, address])).toEqual([
			['https://fixture.example/start', '8.8.8.8'],
			['https://fixture.example/jobs/42', '1.1.1.1']
		]);
	});

	it('does not reconnect if a fresh resolution no longer passes policy', async () => {
		const resolve = vi
			.fn()
			.mockResolvedValueOnce([approved])
			.mockResolvedValueOnce([{ address: '10.0.0.1', family: 4 }]);
		const connect = vi
			.fn<typeof requestPinned>()
			.mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: '/next' } }));
		await expect(
			createPublicReader(resolve, connect)('https://fixture.example/start', options())
		).rejects.toBeInstanceOf(UnsafePublicUrlError);
		expect(connect).toHaveBeenCalledOnce();
	});

	it.each(['http://127.0.0.1/', 'https://other.example/next', 'http://fixture.example/next'])(
		'blocks invalid associated-page redirect %s before a second connection',
		async (location) => {
			const resolve = vi.fn(async () => [approved]);
			const connect = vi
				.fn<typeof requestPinned>()
				.mockResolvedValueOnce(new Response(null, { status: 302, headers: { location } }));
			await expect(
				createPublicReader(resolve, connect)('https://fixture.example/start', {
					...options(),
					sameOrigin: 'https://fixture.example'
				})
			).rejects.toBeInstanceOf(UnsafePublicUrlError);
			expect(resolve).toHaveBeenCalledOnce();
			expect(connect).toHaveBeenCalledOnce();
		}
	);

	it('permits a cross-origin public main-page redirect after fresh validation', async () => {
		const resolve = vi.fn(async (_host: string) => {
			void _host;
			return [approved];
		});
		const connect = vi
			.fn<typeof requestPinned>()
			.mockResolvedValueOnce(
				new Response(null, { status: 301, headers: { location: 'https://other.example/job' } })
			)
			.mockResolvedValueOnce(new Response('Requirements'));
		const result = await createPublicReader(resolve, connect)(
			'https://fixture.example/start',
			options()
		);
		expect(result.url).toBe('https://other.example/job');
		expect(resolve.mock.calls.map(([hostname]) => hostname)).toEqual([
			'fixture.example',
			'other.example'
		]);
	});

	it('bounds the redirect chain, even when each target passes policy', async () => {
		const resolve = vi.fn(async () => [approved]);
		const connect = vi.fn<typeof requestPinned>().mockImplementation(
			async (url) =>
				new Response(null, {
					status: 302,
					headers: { location: '/' + (Number(url.pathname.slice(1)) + 1) }
				})
		);
		await expect(
			createPublicReader(resolve, connect)('https://fixture.example/1', options())
		).rejects.toBeInstanceOf(UnsafePublicUrlError);
		expect(connect).toHaveBeenCalledTimes(5);
	});

	it('honors cancellation while DNS is pending and never opens a late connection', async () => {
		let finish!: (addresses: (typeof approved)[]) => void;
		const resolve = vi.fn(
			() =>
				new Promise<(typeof approved)[]>((r) => {
					finish = r;
				})
		);
		const connect = vi.fn<typeof requestPinned>();
		const controller = new AbortController();
		const pending = createPublicReader(resolve, connect)('https://fixture.example/', {
			...options(),
			signal: controller.signal
		});
		controller.abort();
		await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
		finish([approved]);
		await Promise.resolve();
		expect(connect).not.toHaveBeenCalled();
	});

	it('does not bypass an arbitrary-URL proxy boundary', () => {
		vi.stubEnv('HTTPS_PROXY', 'http://proxy.example:8080');
		expect(() => publicFetch('https://fixture.example/', options())).toThrow(
			PublicProxyUnavailableError
		);
	});
});

describe('pinned socket on an owned local fixture', () => {
	// The production public reader rejects loopback. Test its private transport
	// primitive separately on a server created by this test, not an external host.
	async function fixture(run: (base: string) => Promise<void>) {
		const server = createServer((req, res) => {
			if (req.url === '/large') res.end('x'.repeat(129));
			else if (req.url === '/encoded') {
				res.setHeader('content-encoding', 'gzip');
				res.end('not an identity body');
			} else if (req.url === '/slow') {
				res.write('a');
				// Stay pending until the client cancels.
			} else res.end(JSON.stringify({ host: req.headers.host, path: req.url }));
		});
		await new Promise<void>((resolve, reject) => {
			server.once('error', reject);
			server.listen(0, '127.0.0.1', resolve);
		});
		try {
			await run(`http://fixture.example:${(server.address() as AddressInfo).port}`);
		} finally {
			server.closeAllConnections();
			await new Promise<void>((resolve) => server.close(() => resolve()));
		}
	}

	it('uses the approved socket address without resolving the original hostname, preserving Host and path', async () => {
		await fixture(async (base) => {
			const response = await requestPinned(
				new URL(base + '/jobs/42?source=site'),
				'127.0.0.1',
				options()
			);
			expect(await response.json()).toEqual({
				host: new URL(base).host,
				path: '/jobs/42?source=site'
			});
		});
	});

	it('bounds actual response bytes without trusting a content-length', async () => {
		await fixture(async (base) => {
			await expect(
				requestPinned(new URL(base + '/large'), '127.0.0.1', options())
			).rejects.toBeInstanceOf(ResponseTooLargeError);
			await expect(
				requestPinned(new URL(base + '/encoded'), '127.0.0.1', options())
			).rejects.toThrow('Unexpected response encoding');
		});
	});

	it('cancels a stalled body rather than waiting indefinitely', async () => {
		await fixture(async (base) => {
			const controller = new AbortController();
			const pending = requestPinned(new URL(base + '/slow'), '127.0.0.1', {
				...options(),
				signal: controller.signal
			});
			const timer = setTimeout(() => controller.abort(), 100);
			try {
				await expect(pending).rejects.toThrow();
			} finally {
				clearTimeout(timer);
			}
		});
	});
});
