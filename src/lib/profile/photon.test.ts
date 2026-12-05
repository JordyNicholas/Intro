import { describe, expect, it, vi } from 'vitest';
import { cityQuery, photonEndpoint, photonLabels, readLocationJson, searchPhoton } from './photon';

const city = {
	properties: {
		name: 'Campinas',
		city: 'Campinas',
		type: 'city',
		state: 'São Paulo',
		country: 'Brasil',
		street: 'Hidden street'
	},
	geometry: { coordinates: [1, 2] }
};
const street = { properties: { name: 'Hidden street', type: 'street', city: 'Campinas' } };

describe('optional city suggestions', () => {
	it('requires a deployer-configured HTTPS instance or explicit loopback instance', () => {
		expect(photonEndpoint(undefined)).toBeUndefined();
		expect(photonEndpoint('https://places.example/photon/')?.href).toBe(
			'https://places.example/photon/api'
		);
		expect(photonEndpoint('http://localhost:2322/api')?.href).toBe('http://localhost:2322/api');
		expect(photonEndpoint('http://localhost:2322')?.href).toBe('http://localhost:2322/api');
		for (const invalid of [
			'http://places.example',
			'file:///secret',
			'https://u:p@places.example',
			'https://places.example/?q=ignored'
		]) {
			expect(photonEndpoint(invalid)).toBeUndefined();
		}
	});

	it('only accepts bounded text shaped like a city or region query', () => {
		expect(cityQuery('  São   Paulo, Brasil  ')).toBe('São Paulo, Brasil');
		for (const invalid of [
			'ab',
			'10 Main St',
			'São Paulo@example.com',
			'a'.repeat(90),
			undefined
		]) {
			expect(cityQuery(invalid)).toBeUndefined();
		}
	});

	it('drops duplicate places, street results, and non-display data', () => {
		expect(photonLabels({ features: [city, city, street] })).toEqual([
			'Campinas, São Paulo, Brasil'
		]);
		expect(photonLabels({ features: ['invalid'] })).toEqual([]);
	});

	it('bounds the request, forbids redirects, and sends only coarse search data', async () => {
		const fetcher = vi
			.fn<typeof fetch>()
			.mockResolvedValue(Response.json({ features: [city, street] }));
		const endpoint = photonEndpoint('https://places.example')!;
		expect(
			await searchPhoton(endpoint, 'Campinas', 'en', new AbortController().signal, fetcher)
		).toEqual(['Campinas, São Paulo, Brasil']);
		const [url, init] = fetcher.mock.calls[0];
		expect(new URL(String(url)).searchParams.getAll('layer')).not.toContain('street');
		expect(new URL(String(url)).searchParams.get('q')).toBe('Campinas');
		expect(init).toMatchObject({ redirect: 'error', credentials: 'omit' });
		await expect(readLocationJson(new Response('123456'), 5)).rejects.toThrow('too large');
	});
});
