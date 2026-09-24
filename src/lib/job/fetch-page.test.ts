import { describe, expect, it } from 'vitest';
import {
	discoverAboutLinks,
	isSocialProfileUrl,
	proseFromModule,
	readableFromHtml
} from './fetch-page';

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

describe('readableFromHtml', () => {
	it('reads organization JSON-LD when the body is a JavaScript shell', () => {
		const html = `<!doctype html><html><head>
			<title>Lina: Infraestrutura Completa para Open Finance e Pagamentos</title>
			<script type="application/ld+json">
				{"@type":"Organization","name":"Lina OpenX","description":"Somos a ponte que conecta empresas ao universo de oportunidades do Open Finance.","address":{"addressLocality":"São Paulo"}}
			</script>
		</head><body><div id="root"></div></body></html>`;
		const readable = readableFromHtml(html);
		expect(readable.embedded?.name).toBe('Lina OpenX');
		expect(readable.embedded?.locality).toBe('São Paulo');
		expect(readable.text).toMatch(/Open Finance/);
		expect(readable.text.length).toBeGreaterThan(80);
	});

	it('pulls a sentence out of a client bundle', () => {
		const source = `const x="Somos a ponte que conecta empresas ao universo de oportunidades do Open Finance.";`;
		expect(proseFromModule(source)).toMatch(/Open Finance/);
	});
});

describe('isSocialProfileUrl', () => {
	it('treats a LinkedIn company URL as a social profile', () => {
		expect(isSocialProfileUrl('https://www.linkedin.com/company/lina')).toBe(true);
		expect(isSocialProfileUrl('https://linaopenx.com.br/quem-somos')).toBe(false);
	});
});
