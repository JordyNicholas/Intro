import type { CompanyBriefing } from '$lib/domain/application';
import type { TailorCvInput } from '$lib/cv/tailor';
import { getTemplate } from '$lib/domain/template';
import type { EvalPairId, HistoryId, JobId } from '../types';
import { FIXTURE_STAMP, HISTORIES, HISTORY_IDS, HISTORY_LANG } from './histories';
import { JOBS, JOB_IDS } from './jobs';

export const EVAL_TEMPLATE_ID = 'harvard-college';

export type EvalPair = {
	id: EvalPairId;
	historyId: HistoryId;
	jobId: JobId;
	lang: 'en' | 'pt';
};

export const EVAL_PAIRS: EvalPair[] = HISTORY_IDS.flatMap((historyId) =>
	JOB_IDS.map((jobId) => ({
		id: `${historyId}__${jobId}` as EvalPairId,
		historyId,
		jobId,
		lang: HISTORY_LANG[historyId]
	}))
);

function briefing(jobId: JobId, lang: 'en' | 'pt'): CompanyBriefing {
	const byJob: Record<JobId, Record<'en' | 'pt', { summary: string; themes: string[] }>> = {
		'harbor-backend-en': {
			en: {
				summary: 'Harbor Systems builds operator APIs that stay up.',
				themes: ['APIs', 'uptime']
			},
			pt: {
				summary: 'A Harbor Systems constrói APIs para operadores que valorizam disponibilidade.',
				themes: ['APIs', 'disponibilidade']
			}
		},
		'nimbus-produto-pt': {
			en: {
				summary: 'Atelier Nimbus designs calm digital products for editorial teams.',
				themes: ['editorial products', 'calm design']
			},
			pt: {
				summary: 'O Atelier Nimbus desenha produtos digitais calmos para equipas editoriais.',
				themes: ['produtos editoriais', 'design calmo']
			}
		},
		'cedar-dados-en': {
			en: {
				summary: 'Cedar Metrics helps schools read attendance and homework trends.',
				themes: ['attendance', 'school metrics']
			},
			pt: {
				summary: 'A Cedar Metrics ajuda escolas a ler tendências de frequência e trabalhos.',
				themes: ['frequência', 'métricas escolares']
			}
		}
	};
	const copy = byJob[jobId][lang];
	return {
		summary: copy.summary,
		themes: copy.themes,
		via: 'deterministic',
		updatedAt: FIXTURE_STAMP,
		lang
	};
}

/** Tailor input for one golden pair. Briefing language matches resolved `lang`. */
export function evalTailorInput(pair: EvalPair): TailorCvInput {
	return {
		profile: HISTORIES[pair.historyId](),
		template: getTemplate(EVAL_TEMPLATE_ID),
		job: JOBS[pair.jobId](),
		lang: pair.lang,
		companyBriefing: briefing(pair.jobId, pair.lang),
		approvedFacts: []
	};
}

export function pairById(id: EvalPairId): EvalPair {
	const pair = EVAL_PAIRS.find((p) => p.id === id);
	if (!pair) throw new Error(`Unknown eval pair: ${id}`);
	return pair;
}
