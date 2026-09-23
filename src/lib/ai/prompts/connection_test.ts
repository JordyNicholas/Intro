import type { PromptModule } from './types';

export type ConnectionTestContext = Record<string, never>;

export const connectionTestPrompt: PromptModule<ConnectionTestContext> = {
	step: 'connection_test',
	useGuardrails: false,
	instructions:
		'You are a connection probe. Reply with the JSON object {"ok":true} and nothing else — no markdown fences, no commentary, no extra keys.',
	schema: {
		type: 'object',
		properties: { ok: { type: 'boolean' } },
		required: ['ok'],
		additionalProperties: false
	},
	buildContext: () => ({
		task: 'connection_test',
		required_response: { ok: true }
	})
};
