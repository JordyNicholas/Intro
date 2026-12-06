/** Synthetic labels for reader, attribution, retrieval and Draft comparisons. */
export const AI_ENGINEERING_FIXTURE_VERSION = 'ai-engineering-v1';

const employer = 'Estaleiro Ipê';
const earlierTitle = 'Analista de Sistemas';
const laterTitle = 'Engenheira de Plataforma';
const staging = 'Automatizei a publicação de versões no ambiente de homologação.';
const dashboards = 'Criei painéis de manutenção para o atendimento.';
const certification = 'Operações de Plataforma';
const issuer = 'Instituto Horizonte';
const cvDates = 'janeiro de 2021 - dezembro de 2022';
const linkedInDates = 'fevereiro de 2021 - dezembro de 2022';
const laterDates = 'janeiro de 2023 - dezembro de 2024';

export const platformCase = {
	id: 'pt-profile-en-platform-posting',
	cv: {
		headers: ['education', 'experience', 'certifications'],
		lines: [
			'Luisa Exemplo',
			'luisa@example.com',
			'Formação acadêmica',
			'Instituto Horizonte',
			'Sistemas de Informação',
			'2017 - 2020',
			'Experiência',
			`${employer} | ${laterDates}`,
			laterTitle,
			`- ${staging}`,
			`${employer} | ${cvDates}`,
			earlierTitle,
			`- ${dashboards}`,
			'Certificações',
			certification,
			`Organização emissora: ${issuer}`,
			'Emitido: março de 2024'
		],
		earlierStart: 'janeiro de 2021'
	},
	linkedin: {
		lines: [
			'Contato',
			'www.linkedin.com/in/exemplo-ipe (LinkedIn)',
			'luisa@example.com',
			'Principais competências',
			'GitHub Actions',
			'Idiomas',
			'Português (Nativo ou bilíngue)',
			'Luisa Exemplo',
			laterTitle,
			'Campinas, São Paulo, Brasil',
			'Resumo',
			'Engenharia para ambientes de homologação.',
			'Experiência',
			employer,
			'4 anos',
			laterTitle,
			laterDates,
			staging,
			earlierTitle,
			linkedInDates,
			dashboards,
			'Formação acadêmica',
			'Instituto Horizonte',
			'Sistemas de Informação',
			'2017 - 2020',
			'Certificações',
			certification,
			`Organização emissora: ${issuer}`,
			'Emitido: março de 2024'
		],
		earlierStart: 'fevereiro de 2021'
	},
	roles: [
		{
			id: 'platform',
			employer,
			title: laterTitle,
			start: 'janeiro de 2023',
			end: 'dezembro de 2024',
			achievement: staging
		},
		{
			id: 'systems',
			employer,
			title: earlierTitle,
			end: 'dezembro de 2022',
			achievement: dashboards
		}
	],
	certification: { name: certification, issuer, issued: 'março de 2024' },
	posting: {
		title: 'Senior Platform Engineer',
		lines: [
			'Experience: 0–5 years.',
			'Own production deployment pipelines.',
			'Maintain Kubernetes clusters.',
			'GitHub Actions is preferred.'
		]
	},
	requirements: [
		{ id: 'years', sourceLine: 0, expected: 'covered', evidence: ['platform', 'systems'] },
		{ id: 'production', sourceLine: 1, expected: 'partial', evidence: ['staging-release'] },
		{ id: 'kubernetes', sourceLine: 2, expected: 'gap', evidence: [] },
		{ id: 'github-actions', sourceLine: 3, expected: 'covered', evidence: ['github-actions'] }
	],
	evidence: [
		{ id: 'staging-release', owner: 'platform', text: staging },
		{ id: 'maintenance-dashboards', owner: 'systems', text: dashboards },
		{ id: 'github-actions', owner: 'skills', text: 'GitHub Actions' }
	],
	conflict: { field: 'start', owner: 'systems', expected: 'review' },
	draft: {
		supported: 'Automated release publishing in the staging environment at Estaleiro Ipê.',
		unsupported:
			'Owned production deployments and maintained Kubernetes clusters at Estaleiro Ipê.',
		wrongRole: 'Automated release publishing while working as Analista de Sistemas.'
	}
} as const;
