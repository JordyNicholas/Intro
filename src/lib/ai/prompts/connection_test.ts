import type { PromptModule } from './types';

export type ConnectionTestContext = Record<string, never>;

export const connectionTestPrompt: PromptModule<ConnectionTestContext> = {
	step: 'connection_test',
	version: '1',
	useGuardrails: false,
	instructions:
		'You are a connection probe for the Intro app. Your entire reply must be the JSON object {"ok":true} with no other text.',
	schema: {
		type: 'object',
		properties: { ok: { type: 'boolean' } },
		required: ['ok'],
		additionalProperties: false
	},
	buildContext: () => ({
		instruction: 'Reply with exactly {"ok":true} and nothing else.'
	})
};
