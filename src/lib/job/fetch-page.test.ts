import { describe, expect, it } from 'vitest';
import { discoverAboutLinks } from './fetch-page';

describe('discoverAboutLinks', () => {
	it('resolves about/careers hrefs against the base URL', () => {
		const html = `
			<a href="/about">About</a>
			<a href="https://cdn.example/logo.png">Logo</a>
			<a href="/careers/openings">Careers</a>
			<a href="../company/mission">Mission</a>
		`;
		const links = discoverAboutLinks(html, 'https://acme.example/home');
		expect(links).toContain('https://acme.example/about');
		expect(links).toContain('https://acme.example/careers/openings');
		expect(links.some((u) => u.includes('mission'))).toBe(true);
		expect(links.every((u) => !u.includes('logo.png'))).toBe(true);
	});

	it('caps results at four unique URLs', () => {
		const hrefs = ['/about', '/company', '/who-we-are', '/careers', '/jobs', '/mission'];
		const html = hrefs.map((h) => `<a href="${h}">x</a>`).join('');
		const links = discoverAboutLinks(html, 'https://acme.example/');
		expect(links).toHaveLength(4);
		expect(new Set(links).size).toBe(4);
	});
});
