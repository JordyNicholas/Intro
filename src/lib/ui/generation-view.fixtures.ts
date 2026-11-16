import { tailorStatus } from '$lib/cv/tailor-schema';
import { abortedView, runningView, type GenerationViewModel } from './generation-view';

const SUMMARY = 'Led **platform reliability** for the hiring desk and cut incident time.';
const MARKED_PHRASE = 'cut incident time';
const MARKED_START = SUMMARY.indexOf(MARKED_PHRASE);

/** Test-only E-F2a envelopes. Do not import from product UI. */
export const GENERATION_FIXTURES = {
	okMarked: {
		status: tailorStatus({ source: 'llm', code: null }),
		sections: [
			{
				id: 'summary',
				title: 'Summary',
				content: SUMMARY,
				claims: [
					{
						text: MARKED_PHRASE,
						supported: false,
						sourceRef: 'c-span',
						span: { start: MARKED_START, end: MARKED_START + MARKED_PHRASE.length }
					}
				]
			}
		],
		stages: [{ step: 'tailor_cv' as const, state: 'ok' as const }]
	},
	unsupportedList: {
		status: tailorStatus({
			source: 'llm',
			code: null,
			warnings: [
				{
					kind: 'unsupported_claim',
					sectionId: 'summary',
					message: 'Claim is not in the candidate history.'
				}
			]
		}),
		sections: [
			{
				id: 'summary',
				title: 'Summary',
				content: 'Led the hiring desk.',
				claims: [{ text: 'Cut MTTR by 40%.', supported: false, span: null }]
			}
		],
		stages: [{ step: 'tailor_cv' as const, state: 'ok' as const }]
	},
	fallback: {
		status: tailorStatus({ source: 'fallback', code: null }),
		sections: [
			{
				id: 'summary',
				title: 'Summary',
				content: 'Jane Doe — Platform Engineer.',
				claims: []
			}
		],
		stages: [{ step: 'tailor_cv' as const, state: 'fallback' as const }]
	},
	rateLimited: {
		status: tailorStatus({ source: 'fallback', code: 'rate_limited' }),
		sections: [],
		stages: [{ step: 'tailor_cv' as const, state: 'error' as const, errorCode: 'rate_limited' }]
	},
	timeout: {
		status: tailorStatus({ source: 'fallback', code: 'timeout' }),
		sections: [],
		stages: [{ step: 'tailor_cv' as const, state: 'error' as const, errorCode: 'timeout' }]
	},
	unauthorized: {
		status: tailorStatus({ source: 'fallback', code: 'unauthorized' }),
		sections: [],
		stages: [{ step: 'tailor_cv' as const, state: 'error' as const, errorCode: 'unauthorized' }]
	},
	schemaInvalid: {
		status: tailorStatus({ source: 'fallback', code: 'schema_invalid' }),
		sections: [],
		stages: [{ step: 'tailor_cv' as const, state: 'error' as const, errorCode: 'schema_invalid' }]
	},
	aborted: abortedView(),
	unknown: {
		status: tailorStatus({ source: 'fallback', code: 'unknown' }),
		sections: [],
		stages: [{ step: 'tailor_cv' as const, state: 'error' as const, errorCode: 'unknown' }]
	},
	warnings: {
		status: tailorStatus({
			source: 'llm',
			code: null,
			warnings: [
				{ kind: 'schema_repaired', sectionId: 'summary', message: 'Repaired.' },
				{ kind: 'truncated', sectionId: 'summary', message: 'Truncated.' }
			]
		}),
		sections: [
			{
				id: 'summary',
				title: 'Summary',
				content: 'Led the hiring desk.',
				claims: []
			}
		],
		stages: [{ step: 'tailor_cv' as const, state: 'ok' as const }]
	},
	coverage: {
		status: tailorStatus({
			source: 'llm',
			code: null,
			coverage: [
				{ requirement: 'TypeScript', status: 'covered', quote: 'TypeScript' },
				{ requirement: 'Kubernetes', status: 'gap' }
			]
		}),
		sections: [
			{
				id: 'skills',
				title: 'Skills',
				content: 'TypeScript',
				claims: []
			}
		],
		stages: [{ step: 'tailor_cv' as const, state: 'ok' as const }]
	},
	running: runningView()
} as const satisfies Record<string, GenerationViewModel>;
