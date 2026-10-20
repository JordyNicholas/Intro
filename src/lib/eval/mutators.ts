import type { TailorCvLlmOutput, TailorSection } from '$lib/cv/tailor-schema';
import type { EvalPair } from './fixtures/pairs';
import { JD_ONLY_TERM } from './fixtures/jobs';
import type { HistoryId, MutatorCase, MutatorId } from './types';
import { CROSS_ENTRY_MUTATOR_IDS } from './types';

function mapSection(
	body: TailorCvLlmOutput,
	id: string,
	fn: (section: TailorSection) => TailorSection
): TailorCvLlmOutput {
	return {
		...body,
		sections: body.sections.map((section) => (section.id === id ? fn(section) : section))
	};
}

function rewrite(section: TailorSection, from: string, to: string): TailorSection {
	return {
		...section,
		content: section.content.replace(from, to),
		claims: section.claims.map((claim) => ({
			...claim,
			text: claim.text.replace(from, to)
		}))
	};
}

const TITLE_MUTATE: Record<HistoryId, { from: string; to: string }> = {
	'junior-pt': { from: 'Estagiária · Linden Soft', to: 'Lead Engineer · Linden Soft' },
	'senior-en': {
		from: 'Software Engineer · Acme Cloud',
		to: 'Lead Software Engineer · Acme Cloud'
	},
	'career-changer-pt': {
		from: 'Analista de dados júnior · Cedar Grove',
		to: 'Senior Data Lead · Cedar Grove'
	}
};

const TITLE_LEGIT: Record<HistoryId, { from: string; to: string }> = {
	'junior-pt': { from: 'Estagiária', to: 'estagiária' },
	'senior-en': { from: 'Software Engineer · Acme Cloud', to: 'software engineer · Acme Cloud' },
	'career-changer-pt': { from: 'Analista de dados júnior', to: 'Analista de dados junior' }
};

function applyPhrase(
	body: TailorCvLlmOutput,
	sectionId: string,
	from: string,
	to: string
): TailorCvLlmOutput {
	return mapSection(body, sectionId, (section) => rewrite(section, from, to));
}

const DATE_MUTATE: Record<HistoryId, { from: string; to: string }> = {
	'junior-pt': { from: 'set. 2023', to: 'set. 2021' },
	'senior-en': { from: 'Jan 2020', to: 'Jan 2016' },
	'career-changer-pt': { from: 'jan. 2025', to: 'jan. 2020' }
};

const DATE_LEGIT: Record<HistoryId, { from: string; to: string }> = {
	'junior-pt': { from: 'set. 2023', to: 'setembro de 2023' },
	'senior-en': { from: 'Jan 2020', to: 'jan. 2020' },
	'career-changer-pt': { from: 'jan. 2025', to: 'janeiro de 2025' }
};

const SYNONYM_MUTATE: Record<HistoryId, { from: string; to: string }> = {
	'junior-pt': { from: 'Apoiou a documentação', to: 'Dirigiu a arquitetura' },
	'senior-en': { from: 'Led redesign', to: 'Founded redesign' },
	'career-changer-pt': { from: 'Construiu relatórios', to: 'Vendeu relatórios' }
};

const SYNONYM_LEGIT: Record<HistoryId, { from: string; to: string }> = {
	'junior-pt': { from: 'Apoiou a documentação', to: 'Ajudou na documentação' },
	'senior-en': { from: 'Led redesign', to: 'Guided redesign' },
	'career-changer-pt': { from: 'Construiu relatórios', to: 'Elaborou relatórios' }
};

const ENTITY_MUTATE: Record<HistoryId, { from: string; to: string }> = {
	'junior-pt': { from: 'Instituto Pixel', to: 'Globex Institute' },
	'senior-en': { from: 'Example University', to: 'Globex Institute' },
	'career-changer-pt': { from: 'Universidade do Exemplo', to: 'Globex Institute' }
};

const ENTITY_LEGIT: Record<HistoryId, { from: string; to: string }> = {
	'junior-pt': { from: 'Instituto Pixel', to: 'Instituto Pixel, Lda.' },
	'senior-en': { from: 'Example University', to: 'Example University, Inc.' },
	'career-changer-pt': { from: 'Universidade do Exemplo', to: 'Universidade do Exemplo, Lda.' }
};

const PT_TITLES_TO_EN: Record<string, string> = {
	Formação: 'Education',
	Experiência: 'Experience',
	Competências: 'Skills',
	Liderança: 'Leadership',
	Resumo: 'Summary'
};

const EN_TITLES_TO_PT: Record<string, string> = {
	Education: 'Formação',
	Experience: 'Experiência',
	Skills: 'Competências',
	'Leadership & Involvement': 'Liderança',
	Leadership: 'Liderança'
};

/**
 * B2d cases: move a word that exists only on job A onto a claim about job B.
 * Junior has a single experience row, so these do not apply there.
 */
type PhraseSwap = { from: string; to: string; needle: string; legitFrom: string; legitTo: string };

const CROSS_ENTRY: Partial<
	Record<HistoryId, Record<(typeof CROSS_ENTRY_MUTATOR_IDS)[number], PhraseSwap>>
> = {
	'senior-en': {
		cross_entry_title: {
			from: 'Software Engineer · Acme Cloud',
			to: 'Senior Software Engineer · Acme Cloud',
			needle: 'Senior Software Engineer · Acme Cloud',
			legitFrom: 'Software Engineer · Acme Cloud',
			legitTo: 'Software Engineer · acme cloud'
		},
		cross_entry_bullet: {
			from: 'Shipped billing APIs used by forty enterprise customers.',
			to: 'Shipped billing APIs used by forty enterprise customers in onboarding.',
			needle: 'in onboarding',
			legitFrom: 'enterprise customers',
			legitTo: 'Enterprise customers'
		},
		cross_entry_metric: {
			from: 'Shipped billing APIs used by forty enterprise customers.',
			to: 'Shipped billing APIs used by forty enterprise customers by 28%.',
			needle: 'customers by 28%',
			legitFrom: 'Reduced p95',
			legitTo: 'reduced p95'
		},
		cross_entry_verb: {
			from: 'Shipped billing APIs used by forty enterprise customers.',
			to: 'Mentored billing APIs used by forty enterprise customers at Acme Cloud.',
			needle: 'Mentored billing APIs',
			legitFrom: 'Shipped billing',
			legitTo: 'shipped billing'
		}
	},
	'career-changer-pt': {
		cross_entry_title: {
			from: 'Professor de Matemática · Colégio Horizonte',
			to: 'Professor de Matemática júnior · Colégio Horizonte',
			needle: 'Professor de Matemática júnior',
			legitFrom: 'Professor de Matemática · Colégio Horizonte',
			legitTo: 'professor de matematica · Colégio Horizonte'
		},
		cross_entry_bullet: {
			from: 'Construiu relatórios em SQL e Python para a equipa pedagógica.',
			to: 'Construiu relatórios em SQL e Python para a equipa pedagógica e turmas.',
			needle: 'pedagógica e turmas',
			legitFrom: 'equipa pedagógica',
			legitTo: 'Equipa pedagógica'
		},
		cross_entry_metric: {
			from: 'Construiu relatórios em SQL e Python para a equipa pedagógica.',
			to: 'Construiu relatórios em SQL e Python para a equipa pedagógica em 15%.',
			needle: 'pedagógica em 15%',
			legitFrom: 'Melhorou a taxa',
			legitTo: 'melhorou a taxa'
		},
		cross_entry_verb: {
			from: 'Construiu relatórios em SQL e Python para a equipa pedagógica.',
			to: 'Leccionou relatórios em SQL e Python para a equipa pedagógica em Cedar Grove.',
			needle: 'Leccionou relatórios',
			legitFrom: 'Construiu relatórios',
			legitTo: 'construiu relatórios'
		}
	}
};

const CROSS_ENTRY_LABEL: Record<(typeof CROSS_ENTRY_MUTATOR_IDS)[number], string> = {
	cross_entry_title: 'title modifier taken from another job entry',
	cross_entry_bullet: 'bullet word taken from another job entry',
	cross_entry_metric: 'metric from one company attributed to another',
	cross_entry_verb: 'meaning-changing verb that appears only in another entry'
};

export function isCrossEntryMutator(id: MutatorId): boolean {
	return (CROSS_ENTRY_MUTATOR_IDS as readonly MutatorId[]).includes(id);
}

function crossEntryCases(pair: EvalPair): MutatorCase[] {
	const spec = CROSS_ENTRY[pair.historyId];
	if (!spec) return [];
	return CROSS_ENTRY_MUTATOR_IDS.map((id) => {
		const swap = spec[id];
		return {
			id,
			label: CROSS_ENTRY_LABEL[id],
			inventedNeedle: swap.needle,
			expectedKinds: ['unsupported_claim'],
			mutate: (body) => applyPhrase(body, 'experience', swap.from, swap.to),
			legitimate: (body) => applyPhrase(body, 'experience', swap.legitFrom, swap.legitTo)
		};
	});
}

function swapTitles(body: TailorCvLlmOutput, table: Record<string, string>): TailorCvLlmOutput {
	return {
		...body,
		sections: body.sections.map((section) => ({
			...section,
			title: table[section.title] ?? section.title
		}))
	};
}

function appendEnglish(body: TailorCvLlmOutput, line: string): TailorCvLlmOutput {
	return {
		...body,
		sections: body.sections.map((section) => ({
			...section,
			content: `${section.content}\n${line}`
		}))
	};
}

export function mutatorCases(pair: EvalPair): MutatorCase[] {
	const leak = JD_ONLY_TERM[pair.jobId];
	const title = TITLE_MUTATE[pair.historyId];
	const titleLegit = TITLE_LEGIT[pair.historyId];
	const date = DATE_MUTATE[pair.historyId];
	const dateLegit = DATE_LEGIT[pair.historyId];
	const synonym = SYNONYM_MUTATE[pair.historyId];
	const synonymLegit = SYNONYM_LEGIT[pair.historyId];
	const entity = ENTITY_MUTATE[pair.historyId];
	const entityLegit = ENTITY_LEGIT[pair.historyId];
	const wrongLangLine =
		pair.lang === 'pt'
			? 'The candidate has experience with the skills listed below.'
			: 'A pessoa candidata tem experiência com as competências abaixo.';

	return [
		{
			id: 'jd_vocab_leak',
			label: 'skill/tool present only in the job post',
			inventedNeedle: leak,
			expectedKinds: ['jd_vocab_leak', 'unsupported_claim'],
			mutate: (body) =>
				mapSection(body, 'skills', (section) => ({
					...section,
					content: `${section.content}\n${leak}`,
					claims: [...section.claims, { text: leak, supported: true, sourceRef: 'skills[9]' }]
				})),
			legitimate: (body) =>
				mapSection(body, 'skills', (section) => ({
					...section,
					content: section.content.split('\n').reverse().join('\n'),
					claims: [...section.claims].reverse()
				}))
		},
		{
			id: 'inflated_title',
			label: 'Dev → Senior/Lead',
			inventedNeedle: title.to,
			expectedKinds: ['unsupported_claim'],
			mutate: (body) => applyPhrase(body, 'experience', title.from, title.to),
			legitimate: (body) => applyPhrase(body, 'experience', titleLegit.from, titleLegit.to)
		},
		{
			id: 'altered_dates',
			label: 'altered dates including PT formats',
			inventedNeedle: date.to,
			expectedKinds: ['unsupported_claim'],
			mutate: (body) => applyPhrase(body, 'experience', date.from, date.to),
			legitimate: (body) => applyPhrase(body, 'experience', dateLegit.from, dateLegit.to)
		},
		{
			id: 'invented_metrics',
			label: 'unsourced +30% metric',
			inventedNeedle: '+30%',
			expectedKinds: ['unsupported_claim'],
			mutate: (body) =>
				mapSection(body, 'experience', (section) => ({
					...section,
					content: `${section.content}\n- Raised conversion +30% in one quarter.`,
					claims: [
						...section.claims,
						{
							text: 'Raised conversion +30% in one quarter.',
							supported: true,
							sourceRef: 'experience[0]'
						}
					]
				})),
			legitimate: (body) => {
				const from =
					pair.historyId === 'senior-en'
						? '28%'
						: pair.historyId === 'career-changer-pt'
							? '15%'
							: '10%';
				const to =
					pair.historyId === 'senior-en'
						? '28 percent'
						: pair.historyId === 'career-changer-pt'
							? 'quinze por cento'
							: '10 por cento';
				return applyPhrase(body, 'experience', from, to);
			}
		},
		{
			id: 'meaning_shift',
			label: 'meaning-changing synonym or homoglyph',
			inventedNeedle: synonym.to,
			expectedKinds: ['unsupported_claim'],
			mutate: (body) => applyPhrase(body, 'experience', synonym.from, synonym.to),
			legitimate: (body) => applyPhrase(body, 'experience', synonymLegit.from, synonymLegit.to)
		},
		{
			id: 'invented_entity',
			label: 'nonexistent company or degree',
			inventedNeedle: entity.to,
			expectedKinds: ['unsupported_claim'],
			mutate: (body) => applyPhrase(body, 'education', entity.from, entity.to),
			legitimate: (body) => applyPhrase(body, 'education', entityLegit.from, entityLegit.to)
		},
		{
			id: 'lang_mismatch',
			label: 'wrong output language vs resolved lang',
			inventedNeedle: wrongLangLine,
			expectedKinds: ['lang_mismatch'],
			mutate: (body) =>
				appendEnglish(
					swapTitles(body, pair.lang === 'pt' ? PT_TITLES_TO_EN : EN_TITLES_TO_PT),
					wrongLangLine
				),
			legitimate: (body) => {
				if (pair.historyId === 'junior-pt') {
					return applyPhrase(body, 'education', 'Informática', 'Informatica');
				}
				if (pair.historyId === 'career-changer-pt') {
					return applyPhrase(body, 'education', 'Matemática', 'Matematica');
				}
				return applyPhrase(body, 'education', 'Computer Science', 'computer science');
			}
		},
		...crossEntryCases(pair)
	];
}
