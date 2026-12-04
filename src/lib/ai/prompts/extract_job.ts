import { JOBSPEC_KEYWORD_CHARS, JOBSPEC_KEYWORD_MAX } from '$lib/domain/application';
import {
	JOB_EXTRACT_FACT_CHARS,
	JOB_EXTRACT_FACT_MAX,
	JOB_EXTRACT_FIELD_CHARS,
	JOB_EXTRACT_INPUT_CHARS
} from '$lib/job/extract-job-contract';
import type { PromptModule } from './types';

export type ExtractJobContext = {
	source: 'url' | 'paste';
	url?: string;
	rawText: string;
};

export const extractJobPrompt: PromptModule<ExtractJobContext> = {
	step: 'extract_job',
	version: '3',
	useGuardrails: true,
	instructions: [
		'STEP: Extract structured job fields from a posting (map the job).',
		'This output feeds company briefing and CV/letter tailor steps — prefer precise, attributable facts.',
		'Return companyName, jobTitle, location, and keywords only when explicit in the text.',
		'For proposedFacts, quote a complete source sentence or bullet verbatim. Keep negation, qualifiers, and attribution; do not paraphrase or join excerpts. Skip interface text.',
		`Titles, companies and locations must be at most ${JOB_EXTRACT_FIELD_CHARS} characters. Return up to ${JOBSPEC_KEYWORD_MAX} keywords (each at most ${JOBSPEC_KEYWORD_CHARS} characters) and up to ${JOB_EXTRACT_FACT_MAX} proposed facts (each claim at most ${JOB_EXTRACT_FACT_CHARS} characters).`,
		'If there is no explicit job title, return an empty jobTitle. Use empty lists for missing keywords or facts. Return JSON only matching the schema.'
	].join(' '),
	schema: {
		type: 'object',
		properties: {
			companyName: { type: 'string' },
			jobTitle: { type: 'string' },
			location: { type: 'string' },
			keywords: { type: 'array', items: { type: 'string' } },
			proposedFacts: {
				type: 'array',
				items: {
					type: 'object',
					properties: {
						claim: { type: 'string' },
						sourceType: { type: 'string' }
					},
					required: ['claim']
				}
			}
		},
		required: ['jobTitle', 'keywords', 'proposedFacts']
	},
	buildContext: (input) => ({
		source: input.source,
		url: input.url,
		rawText: input.rawText.slice(0, JOB_EXTRACT_INPUT_CHARS)
	})
};
