import type { PromptModule } from './types';

export type ConnectionTestContext = Record<string, never>;

export const connectionTestPrompt: PromptModule<ConnectionTestContext> = {
	step: 'connection_test',
	useGuardrails: false,
	instructions: 'Reply with JSON only. Return {"ok":true} exactly.',
	schema: {
		type: 'object',
		properties: { ok: { type: 'boolean' } },
		required: ['ok'],
		additionalProperties: false
	},
	buildContext: () => ({ ping: true })
};
