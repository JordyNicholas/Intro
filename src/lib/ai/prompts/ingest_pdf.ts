import type { PromptModule } from './types';

export type IngestPdfContext = {
	fileName: string;
	extractedText: string;
	lang?: 'en' | 'pt';
};

export const ingestPdfPrompt: PromptModule<IngestPdfContext> = {
	step: 'ingest_pdf',
	useGuardrails: true,
	instructions: [
		'Structure a CV/resume from the extracted PDF/DOCX text into a Profile JSON.',
		'Fill identity, summary, experience[], education[], skills[], languages[], links[] only from the text.',
		'Use needs_user_input for missing critical fields (name, recent role).',
		'Return JSON only matching the schema.'
	].join(' '),
	schema: {
		type: 'object',
		properties: {
			identity: {
				type: 'object',
				properties: {
					fullName: { type: 'string' },
					email: { type: 'string' },
					phone: { type: 'string' },
					location: { type: 'string' },
					headline: { type: 'string' }
				}
			},
			summary: { type: 'string' },
			experience: { type: 'array' },
			education: { type: 'array' },
			skills: { type: 'array', items: { type: 'string' } },
			languages: { type: 'array', items: { type: 'string' } },
			links: { type: 'array', items: { type: 'string' } },
			needs_user_input: { type: 'array', items: { type: 'string' } }
		},
		required: ['identity', 'experience', 'education', 'skills']
	},
	buildContext: (input) => ({
		source: 'pdf',
		fileName: input.fileName,
		lang: input.lang ?? 'en',
		extractedText: input.extractedText.slice(0, 24_000)
	})
};
