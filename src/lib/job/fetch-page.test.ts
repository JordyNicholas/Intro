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

	it('does not treat a LinkedIn company URL as an about page', () => {
		const html = `
			<a href="https://www.linkedin.com/company/cielo/">LinkedIn</a>
			<a href="/about">About</a>
			<a href="https://www.facebook.com/cielo">Facebook</a>
		`;
		const links = discoverAboutLinks(html, 'https://www.cielo.com.br/etica-e-integridade/');
		expect(links.some((u) => /linkedin\.com/i.test(u))).toBe(false);
		expect(links.some((u) => /facebook\.com/i.test(u))).toBe(false);
		expect(links).toContain('https://www.cielo.com.br/about');
	});

	it('caps results at four unique URLs', () => {
		const hrefs = ['/about', '/company', '/who-we-are', '/careers', '/jobs', '/mission'];
		const html = hrefs.map((h) => `<a href="${h}">x</a>`).join('');
		const links = discoverAboutLinks(html, 'https://acme.example/');
		expect(links).toHaveLength(4);
		expect(new Set(links).size).toBe(4);
	});
});
