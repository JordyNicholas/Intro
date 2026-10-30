import type { PromptModule } from './types';

export type ConnectionTestContext = Record<string, never>;

export const connectionTestPrompt: PromptModule<ConnectionTestContext> = {
	step: 'connection_test',
	version: '1.1',
	useGuardrails: false,
	instructions:
		'You are a connection probe for the Intro app. Reply with exactly {"ok":true} — double-quoted key, boolean true, no markdown fences, no commentary, no extra keys.',
	schema: {
		type: 'object',
		properties: { ok: { type: 'boolean' } },
		required: ['ok'],
		additionalProperties: false
	},
	buildContext: () => ({
		instruction:
			'Output exactly {"ok":true} and nothing else. The key ok must be double-quoted JSON.'
	})
};
