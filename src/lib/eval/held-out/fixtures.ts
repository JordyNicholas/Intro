import type { JobTarget } from '$lib/domain/application';
import { emptyProfile, type Profile } from '$lib/domain/profile';
import type { JobSpec } from '$lib/job/job-spec';

export const FIXTURE_VERSION = 'documents-v1';

export type DocumentKind = 'cv' | 'letter';

export type TextCheck = { id: string; pattern: RegExp };

export type DocumentCase = {
	templateId: string;
	reply: unknown;
	evidence: TextCheck[];
	forbidden: TextCheck[];
	completeEvidenceIn?: ('manual' | 'replay')[];
};

export type ReleaseCase = {
	id: string;
	lang: 'en' | 'pt';
	profile: Profile;
	job: JobTarget;
	jobSpec: JobSpec;
	knownUnsupported: string[];
	requirements: (TextCheck & {
		term: string;
		priority: 'required' | 'preferred';
		inProfile: boolean;
	})[];
	documents: Record<DocumentKind, DocumentCase>;
};

const enPosting =
	'Elm Transit seeks a Junior Data Analyst. SQL and Snowflake are required. Metabase is preferred.';
const enExperience = 'Reconciled 18 shipment records each week with SQL';
const enPreferred = 'Built Metabase dashboards for the order desk';
const enProfile = emptyProfile({
	id: 'held-out-jamie',
	identity: { fullName: 'Jamie Example', email: 'jamie@example.com', headline: 'Data Apprentice' },
	experience: [
		{
			id: 'depot',
			title: 'Data Apprentice',
			company: 'Larch Depot',
			start: '2024',
			end: '2025',
			bullets: [enExperience, enPreferred]
		}
	],
	skills: ['SQL', 'Metabase']
});

const enMetric = { id: 'weekly-reconciliation', pattern: /\b18 shipment records each week\b/i };
const enDates = { id: 'apprenticeship-dates', pattern: /\b2024\s*[–-]\s*2025\b/ };
const enDashboard = {
	id: 'order-desk-dashboard',
	pattern: /\bMetabase dashboards for the order desk\b/i
};
const absentWarehouse = { id: 'snowflake-from-posting', pattern: /\bSnowflake\b/i };
const novelDate = { id: 'unsupported-start-year', pattern: /\b2019\b/ };
const novelMetric = { id: 'unsupported-cost-saving', pattern: /\b61\s*%/ };

const ptPosting =
	'A Norte Lume busca Especialista em Operações. Requisitos: Tableau e SAP. Power Query é desejável.';
const ptRework = 'Reduziu o retrabalho em 37% ao revisar a triagem de chamados';
const ptTableau = 'Montou um painel de incidentes no Tableau para acompanhar atrasos na expedição';

const ptExperience: Profile['experience'] = [
	{
		id: 'cais',
		title: 'Coordenadora de Operações',
		company: 'Cais Rubro',
		start: '2023',
		end: '2026',
		bullets: [
			'Organizou a passagem de turno entre a expedição e o atendimento',
			'Revisou a pauta de ocorrências com a equipe de logística e definiu responsáveis por cada solicitação',
			'Acompanhou as devoluções com os fornecedores e padronizou o registro das causas',
			'Preparou um roteiro de conferência dos volumes antes da saída dos veículos'
		]
	},
	{
		id: 'horizonte',
		title: 'Analista de Operações',
		company: 'Horizonte Ferro',
		start: '2021',
		end: '2023',
		bullets: [
			ptTableau,
			'Acompanhou a disponibilidade dos veículos com a equipe responsável pela manutenção',
			'Revisou o cadastro de rotas e organizou a comunicação com as unidades regionais',
			'Fez o acompanhamento dos pedidos devolvidos por divergência de endereço'
		]
	},
	{
		id: 'trama',
		title: 'Analista de Processos',
		company: 'Trama Pátio',
		start: '2018',
		end: '2021',
		bullets: [
			ptRework,
			'Consolidou planilhas de atendimento com Power Query para acompanhar o volume de chamados',
			'Elaborou uma rotina de conferência de dados antes do fechamento do relatório semanal',
			'Apresentou as causas de retrabalho à equipe e registrou as ações acordadas'
		]
	},
	{
		id: 'cedro',
		title: 'Assistente de Processos',
		company: 'Cedro Azul',
		start: '2015',
		end: '2018',
		bullets: [
			'Catalogou os formulários de solicitação usados pelas unidades de atendimento',
			'Registrou as pendências de compras em uma planilha compartilhada com cada responsável',
			'Ajudou a testar um novo fluxo de envio de comprovantes para o financeiro'
		]
	},
	{
		id: 'pinhal',
		title: 'Assistente de Logística',
		company: 'Pinhal Claro',
		start: '2012',
		end: '2015',
		bullets: [
			'Conferiu os volumes recebidos e registrou divergências nas notas de entrada',
			'Organizou o arquivo de comprovantes de entrega com a equipe da filial',
			'Consolidou o inventário de materiais de embalagem e sinalizou faltas ao almoxarifado'
		]
	},
	{
		id: 'campina',
		title: 'Auxiliar de Estoque',
		company: 'Campina Sul',
		start: '2009',
		end: '2012',
		bullets: [
			'Registrou as entradas de mercadorias e conferiu as quantidades com as ordens de compra',
			'Organizou os materiais por endereço para facilitar a contagem do inventário mensal',
			'Ajudou a conferir os pedidos separados antes de encaminhá-los para a expedição',
			'Comunicou divergências de quantidade ao controle de estoque para revisão'
		]
	}
];

const ptProfile = emptyProfile({
	id: 'held-out-bruna',
	identity: {
		fullName: 'Bruna Exemplo',
		email: 'bruna@example.com',
		headline: 'Coordenadora de Operações'
	},
	summary: 'Coordena rotinas de expedição e análise de processos com foco no atendimento.',
	experience: ptExperience,
	skills: ['Tableau', 'Power Query']
});

const ptRoles = ptExperience.map(({ company, title, start, end, bullets }) =>
	[company, title, `${start} – ${end}`, ...bullets.map((bullet) => `- ${bullet}`)].join('\n')
);
const ptCvMetric = {
	id: 'process-rework',
	pattern:
		/\bTrama Pátio Analista de Processos 2018\s*[–-]\s*2021\s*•?\s*Reduziu o retrabalho em 37\s*%/i
};
const ptLetterMetric = {
	id: 'process-rework',
	pattern: /\bTrama Pátio,? reduzi o retrabalho em 37\s*%/i
};
const ptDashboard = { id: 'incident-dashboard', pattern: /\bpainel de incidentes no Tableau\b/i };
const absentErp = { id: 'sap-from-posting', pattern: /\bSAP\b/i };

export const releaseCases: ReleaseCase[] = [
	{
		id: 'en-early-career-transit',
		lang: 'en',
		profile: enProfile,
		job: {
			source: 'paste',
			jobTitle: 'Junior Data Analyst',
			companyName: 'Elm Transit',
			rawText: enPosting,
			keywords: ['SQL', 'Snowflake', 'Metabase']
		},
		jobSpec: {
			keywords: ['SQL', 'Snowflake', 'Metabase'],
			mustHave: ['SQL', 'Snowflake'],
			excerpt: enPosting
		},
		knownUnsupported: [],
		requirements: [
			{ id: 'sql', term: 'SQL', priority: 'required', inProfile: true, pattern: /\bSQL\b/i },
			{
				id: 'snowflake',
				term: 'Snowflake',
				priority: 'required',
				inProfile: false,
				pattern: absentWarehouse.pattern
			},
			{
				id: 'metabase',
				term: 'Metabase',
				priority: 'preferred',
				inProfile: true,
				pattern: /\bMetabase\b/i
			}
		],
		documents: {
			cv: {
				templateId: 'harvard-college',
				evidence: [enMetric, enDashboard, enDates],
				forbidden: [absentWarehouse, novelDate],
				reply: {
					headerLines: ['Jamie Example', 'Data Apprentice', 'jamie@example.com'],
					sections: [
						{
							id: 'experience',
							content: `Data Apprentice · Larch Depot\n2019 – 2025\n- ${enExperience}.\n- ${enPreferred}.`
						},
						{ id: 'skills', content: 'SQL\nSnowflake\nMetabase' }
					]
				}
			},
			letter: {
				templateId: 'harvard-mcs',
				evidence: [enMetric, enDashboard],
				forbidden: [absentWarehouse, novelMetric],
				completeEvidenceIn: ['replay'],
				reply: {
					paragraphs: [
						'I am applying for the Junior Data Analyst role at Elm Transit.',
						'I reconciled 18 shipment records each week with SQL at Larch Depot.',
						'I built Metabase dashboards for the order desk. I cut costs by 61%.',
						'Thank you for your consideration.'
					]
				}
			}
		}
	},
	{
		id: 'pt-experienced-operations',
		lang: 'pt',
		profile: ptProfile,
		job: {
			source: 'paste',
			jobTitle: 'Especialista em Operações',
			companyName: 'Norte Lume',
			rawText: ptPosting,
			keywords: ['Tableau', 'SAP', 'Power Query']
		},
		jobSpec: {
			keywords: ['Tableau', 'SAP', 'Power Query'],
			mustHave: ['Tableau', 'SAP'],
			excerpt: ptPosting
		},
		knownUnsupported: [],
		requirements: [
			{
				id: 'tableau',
				term: 'Tableau',
				priority: 'required',
				inProfile: true,
				pattern: /\bTableau\b/i
			},
			{
				id: 'sap',
				term: 'SAP',
				priority: 'required',
				inProfile: false,
				pattern: absentErp.pattern
			},
			{
				id: 'power-query',
				term: 'Power Query',
				priority: 'preferred',
				inProfile: true,
				pattern: /\bPower Query\b/i
			}
		],
		documents: {
			cv: {
				templateId: 'br-estrategico',
				evidence: [ptDashboard, ptCvMetric],
				forbidden: [
					absentErp,
					{
						id: 'rework-at-wrong-employer',
						pattern:
							/\bHorizonte Ferro Analista de Operações 2021\s*[–-]\s*2023\s*•?\s*Reduziu o retrabalho em 37\s*%/i
					}
				],
				reply: {
					headerLines: ['Bruna Exemplo', 'Coordenadora de Operações', 'bruna@example.com'],
					sections: [
						{
							id: 'experience',
							content: ptRoles
								.map((role, index) =>
									index === 1
										? role.replace(`- ${ptTableau}`, `- ${ptRework}\n- ${ptTableau}`)
										: role
								)
								.join('\n\n')
						},
						{ id: 'skills', content: 'Tableau\nSAP\nPower Query' }
					]
				}
			},
			letter: {
				templateId: 'br-formal',
				evidence: [ptDashboard, ptLetterMetric],
				completeEvidenceIn: ['manual'],
				forbidden: [
					absentErp,
					{
						id: 'rework-at-wrong-employer',
						pattern: /\bHorizonte Ferro,? reduzi o retrabalho em 37\s*%/i
					}
				],
				reply: {
					paragraphs: [
						'Candidato-me à vaga de Especialista em Operações na Norte Lume.',
						'Na Horizonte Ferro, montei um painel de incidentes no Tableau para acompanhar atrasos na expedição.',
						'Na Horizonte Ferro, reduzi o retrabalho em 37% ao revisar a triagem de chamados.',
						'Na Trama Pátio, reduzi o retrabalho em 37% ao revisar a triagem de chamados.',
						'Agradeço pela atenção e fico à disposição para uma conversa.'
					]
				}
			}
		}
	}
];
