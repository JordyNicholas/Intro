import type { AiConnection, LlmProvider } from '$lib/domain/ai-connection';
import { createGeminiProvider } from './gemini';
import { createNoopProvider } from './noop';

export function resolveProvider(connection: AiConnection): LlmProvider | null {
	if (connection.kind === 'manual' || connection.status === 'manual') {
		return null;
	}

	if (connection.provider === 'noop') {
		return createNoopProvider();
	}

	if (connection.kind === 'api' && connection.provider === 'gemini') {
		if (!connection.apiKey || !connection.model) return null;
		return createGeminiProvider({
			apiKey: connection.apiKey,
			model: connection.model,
			baseUrl: connection.baseUrl
		});
	}

	// openai / openrouter / ollama / cli — wired in follow-ups
	return null;
}
