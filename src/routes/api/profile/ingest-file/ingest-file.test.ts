import { PDFDocument, StandardFonts } from 'pdf-lib';
import { expect, it } from 'vitest';
import { POST } from './+server';

it.each([
	{
		lang: 'en',
		heading: [
			'Experience',
			'Personal Projects',
			'Education',
			'Skills',
			'Languages',
			'Licenses and Certifications'
		],
		location: 'Grove City, US (Remote)',
		degree: 'Bachelor of Design',
		language: 'English: Native | Spanish: B1',
		expectedLanguages: ['English: Native', 'Spanish: B1'],
		expiry: 'Feb 2028',
		certDate: 'Feb 2025 (valid through Feb 2028)'
	},
	{
		lang: 'pt',
		heading: [
			'Experiência',
			'Projetos pessoais',
			'Formação',
			'Competências',
			'Idiomas',
			'Licenças e Certificações'
		],
		location: 'Vila Exemplo, Brasil (Remoto)',
		degree: 'Bacharelado em Design',
		language: 'Português: Nativo | Espanhol: B1',
		expectedLanguages: ['Português: Nativo', 'Espanhol: B1'],
		expiry: 'Fev 2028',
		certDate: 'Fev 2025 (válido até Fev 2028)'
	}
])(
	'maps explicit work, education and credential boundaries in a real PDF ($lang)',
	async ({ lang, heading, location, degree, language, expectedLanguages, expiry, certDate }) => {
		const [work, projects, education, skills, languages, certs] = heading;
		const doc = await PDFDocument.create();
		const page = doc.addPage();
		const font = await doc.embedFont(StandardFonts.Helvetica);
		const lines = [
			'Sam Example',
			work!,
			'Service Designer',
			`Cedar Studio | ${location} | Jan 2023 - Mar 2025`,
			'Worked with three teams on the launch.',
			'- Coordinated research with operators,',
			'suppliers, and engineering staff.',
			'Support Associate | Birch Workshop | Jan 2021 - Jan 2023',
			projects!,
			projects!,
			`Independent | ${location} | Mar 2025 - Jun 2025`,
			'- Designed a scheduling tool.',
			education!,
			degree,
			'Example College | Jan 2017 - Mar 2020',
			skills!,
			'Frontend',
			'CSS, HTML,',
			'responsive web design.',
			'Backend',
			'Node.js, distributed',
			'systems, REST.',
			languages!,
			language,
			certs!,
			`Cloud Basics | Cedar Academy | ${certDate}`,
			'Other Academy: Introduction to Design (Mar 2024); Design &',
			'Research (Jan 2025)'
		];
		lines.forEach((line, index) =>
			page.drawText(line, { x: 24, y: 800 - index * 18, size: 11, font })
		);
		const bytes = new Uint8Array(await doc.save());
		const form = new FormData();
		form.set('file', new File([bytes], 'synthetic.pdf', { type: 'application/pdf' }));
		form.set('source', 'cv');
		form.set('lang', lang);

		const response = await POST({
			request: new Request('http://localhost/api/profile/ingest-file', {
				method: 'POST',
				body: form
			})
		} as Parameters<typeof POST>[0]);
		expect(response.status).toBe(200);
		const result = await response.json();
		expect(result).toMatchObject({ parser: 'cv', via: 'deterministic' });
		expect(result.profile.experience).toMatchObject([
			{
				title: 'Service Designer',
				company: 'Cedar Studio',
				location,
				start: 'Jan 2023',
				end: 'Mar 2025',
				bullets: [
					'Worked with three teams on the launch.',
					'Coordinated research with operators, suppliers, and engineering staff.'
				]
			},
			{ title: 'Support Associate', company: 'Birch Workshop', bullets: [] },
			{ title: projects, company: 'Independent', bullets: ['Designed a scheduling tool.'] }
		]);
		expect(result.profile.education).toMatchObject([
			{ degree, school: 'Example College', start: 'Jan 2017', end: 'Mar 2020' }
		]);
		expect(result.profile.skills).toEqual([
			'CSS',
			'HTML',
			'responsive web design',
			'Node.js',
			'distributed systems',
			'REST'
		]);
		expect(result.profile.languages).toEqual(expectedLanguages);
		expect(result.profile.certifications).toMatchObject([
			{ name: 'Cloud Basics', issuer: 'Cedar Academy', expires: expiry },
			'Other Academy: Introduction to Design (Mar 2024); Design & Research (Jan 2025)'
		]);
		expect(result.profile.rawSources[0].cvSectionOrder).toEqual([
			'experience',
			'education',
			'skills',
			'languages',
			'certifications'
		]);
	}
);
