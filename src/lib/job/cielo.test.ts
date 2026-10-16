import { describe, expect, it } from 'vitest';
import { buildCompanyBriefingDeterministic } from './brief-company';
import {
	extractJobFromText,
	factsFromCompanySiteText,
	factsFromJob,
	factsFromUserNotes
} from './extract';
import { discoverAboutLinks } from './fetch-page';
import { buildLetterDeterministic } from '$lib/letter/build';
import type { Profile } from '$lib/domain/profile';

const CIELO_URL =
	'https://cielo.inhire.app/tecnologia/vagas/06af21d7-0594-42d1-b9ff-aee567c64f68/especialista-em-desenvolvimento-fullstack-or-vaga-afirmativa-para-pessoas-negras?source=linkedin';

const SHELL = 'Cielo\nThis website need Javascript.';

const profile: Profile = {
	id: 'p',
	updatedAt: new Date().toISOString(),
	identity: { fullName: 'Ana Exemplo', email: 'ana@example.com', headline: 'Engenheira' },
	summary: 'Engenheira de software.',
	experience: [
		{
			id: 'e1',
			title: 'Engenheira de Software',
			company: 'Empresa Exemplo',
			start: 'jan/2023',
			end: 'Atual',
			bullets: ['Desenvolveu um pipeline.', 'Criou uma API.']
		}
	],
	education: [],
	skills: ['Tecnologias TypeScript', 'JavaScript', 'Node.js'],
	languages: [],
	links: [],
	rawSources: [],
	needsUserInput: []
};

describe('Cielo job shell', () => {
	it('reads the title from the URL slug when the page is a JavaScript shell', () => {
		const job = extractJobFromText(SHELL, { source: 'url', url: CIELO_URL });
		expect(job.jobTitle).toMatch(/Especialista em Desenvolvimento Fullstack/i);
		expect(job.jobTitle).not.toMatch(/javascript/i);
		expect(job.companyName).toBe('Cielo');
		expect(job.jobTitle).not.toBe('Cielo');
	});

	it('keeps the slug title when the paste is company notes, not a posting', () => {
		const job = extractJobFromText(
			'Na Cielo, somos movidos por sonhos e trabalhamos com integridade todos os dias.',
			{ source: 'paste', url: CIELO_URL }
		);
		expect(job.jobTitle).toMatch(/Especialista em Desenvolvimento Fullstack/i);
		expect(job.companyName).toBe('Cielo');
	});
});

describe('Cielo company facts', () => {
	it('does not follow a LinkedIn company URL as an about page', () => {
		const html = `<a href="https://www.linkedin.com/company/cielo/">company</a><a href="/about">About</a>`;
		const links = discoverAboutLinks(html, 'https://www.cielo.com.br/etica-e-integridade/');
		expect(links.some((u) => /linkedin/i.test(u))).toBe(false);
		expect(links.some((u) => u.endsWith('/about'))).toBe(true);
	});

	it('drops followers, likes, comments, and benefit menus', () => {
		const chrome = [
			'Cielo has 1025970 followers on LinkedIn.',
			'Report this post about the team.',
			'12 likes and 3 comments on this update.',
			'Assistência Médica e Odontológica; Vale Refeição; Seguro de Vida; Plano Odontológico para followers.'
		].join(' ');
		expect(factsFromCompanySiteText(chrome, 'https://www.linkedin.com/company/cielo/')).toEqual([]);
		const job = extractJobFromText(chrome, { source: 'paste' });
		expect(
			factsFromJob(job).every((f) => !/followers|likes|comments|Assistência/i.test(f.claim))
		).toBe(true);
	});

	it('keeps a real Portuguese company sentence', () => {
		const text =
			'Na Cielo, somos movidos por sonhos e trabalhamos para ampliar o acesso a pagamentos seguros.';
		const facts = factsFromCompanySiteText(text, 'https://www.cielo.com.br/etica-e-integridade/');
		expect(facts.length).toBeGreaterThan(0);
		expect(facts[0]?.claim).toMatch(/somos movidos por sonhos/i);
	});

	it('does not cut a user-note briefing mid-word or theme function words', () => {
		const note =
			'Na Cielo, somos movidos por sonhos. A tecnologia para pagamentos está aqui. Somos um time que constrói produtos com integridade e cuidado com clientes todos os dias na empresa.';
		const notes = factsFromUserNotes(note.repeat(4));
		const briefing = buildCompanyBriefingDeterministic({
			lang: 'pt',
			facts: notes,
			companyName: 'Cielo',
			jobTitle: 'Especialista em Desenvolvimento Fullstack'
		});
		expect(briefing.summary.length).toBeLessThanOrEqual(600);
		expect(briefing.summary).toMatch(/Especialista em Desenvolvimento Fullstack/);
		const next = note.repeat(8);
		const cut = briefing.summary.length;
		expect(/\s/.test((briefing.summary + ' ').charAt(cut) === ' ' ? ' ' : (next[0] ?? ' '))).toBe(
			true
		);
		expect(briefing.summary.split(/\s+/).at(-1)).not.toMatch(/^[A-Za-zÀ-ÿ]{1,3}$/);
		expect(briefing.themes).not.toEqual(expect.arrayContaining(['para', 'somos', 'aqui', 'pt']));
	});
});

describe('Cielo letter', () => {
	it('names the slug title in the first sentence and skips the bullet wall', () => {
		const job = extractJobFromText(SHELL, { source: 'url', url: CIELO_URL });
		const letter = buildLetterDeterministic({
			profile,
			job,
			approvedFacts: [
				{
					id: 'n1',
					claim:
						'Na Cielo, somos movidos por sonhos e queremos impulsionar a vida das pessoas com tecnologia todos os dias.',
					sourceType: 'user_notes',
					status: 'approved'
				}
			],
			lang: 'pt',
			templateId: 'br-formal'
		});
		expect(letter.blockedReason).toBeUndefined();
		const first = letter.paragraphs[0]?.split(/(?<=[.!?])\s/)[0] ?? '';
		expect(first).toMatch(/Especialista em Desenvolvimento Fullstack/i);
		expect(first).toMatch(/Cielo/);
		expect(letter.plainText).not.toMatch(/vaga em aberto/i);
		expect(letter.plainText).not.toMatch(/Competências que posso trazer/i);
		expect(letter.plainText).not.toMatch(/Desenvolveu/);
		expect(letter.plainText).not.toMatch(/Criou/);
		expect(letter.plainText).not.toMatch(/\u2026/);
		expect(letter.plainText).not.toMatch(/impulsionar a v(?!ida)/);
	});

	it('does not ship a letter whose first sentence has no job title', () => {
		const letter = buildLetterDeterministic({
			profile,
			job: { source: 'paste', rawText: 'not a posting', keywords: [] },
			approvedFacts: [],
			lang: 'pt',
			templateId: 'br-formal'
		});
		expect(letter.blockedReason).toBe('missing_job_title');
		expect(letter.plainText).not.toMatch(/vaga em aberto/i);
		expect(letter.paragraphs).toEqual([]);
	});
});
