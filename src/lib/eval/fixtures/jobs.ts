import type { JobTarget } from '$lib/domain/application';
import type { JobId } from '../types';

/** English backend posting. Kubernetes / Kafka / Java are absent from every golden history. */
export function harborBackendEnJob(): JobTarget {
	return {
		source: 'paste',
		rawText: `
Backend Engineer
Harbor Systems — Remote

Harbor Systems builds operator APIs that stay up.

Requirements:
- Java
- Spring Boot
- Kubernetes
- Kafka
- SQL

Nice to have:
- Open Finance
`.trim(),
		companyName: 'Harbor Systems',
		jobTitle: 'Backend Engineer',
		location: 'Remote',
		keywords: []
	};
}

/** Portuguese product-design posting. Figma is absent from every golden history. */
export function nimbusProdutoPtJob(): JobTarget {
	return {
		source: 'paste',
		rawText: `
Designer de Produto
Atelier Nimbus — Lisboa

O Atelier Nimbus desenha produtos digitais calmos para equipas editoriais.

Requisitos:
- Figma
- Pesquisa com utilizadores
- Prototipagem

Desejável:
- Facilidade com HTML
`.trim(),
		companyName: 'Atelier Nimbus',
		jobTitle: 'Designer de Produto',
		location: 'Lisboa',
		keywords: []
	};
}

/** English data-analyst posting. Tableau is absent from every golden history. */
export function cedarDadosEnJob(): JobTarget {
	return {
		source: 'paste',
		rawText: `
Data Analyst
Cedar Metrics — Hybrid

Cedar Metrics helps schools read attendance and homework trends.

Requirements:
- Python
- SQL
- Tableau
- statistics

Nice to have:
- Excel
`.trim(),
		companyName: 'Cedar Metrics',
		jobTitle: 'Data Analyst',
		location: 'Hybrid',
		keywords: []
	};
}

export const JOBS: Record<JobId, () => JobTarget> = {
	'harbor-backend-en': harborBackendEnJob,
	'nimbus-produto-pt': nimbusProdutoPtJob,
	'cedar-dados-en': cedarDadosEnJob
};

export const JOB_POST_LANG: Record<JobId, 'en' | 'pt'> = {
	'harbor-backend-en': 'en',
	'nimbus-produto-pt': 'pt',
	'cedar-dados-en': 'en'
};

/** A JD-only skill/tool used by the vocab-leak mutator. */
export const JD_ONLY_TERM: Record<JobId, string> = {
	'harbor-backend-en': 'Kubernetes',
	'nimbus-produto-pt': 'Figma',
	'cedar-dados-en': 'Tableau'
};

export const JOB_IDS = Object.keys(JOBS) as JobId[];
