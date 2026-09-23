import type { AiConnection, LlmProvider } from '$lib/domain/ai-connection';
import { createGeminiProvider } from './gemini';
import { createNoopProvider } from './noop';
import { createOllamaProvider } from './ollama';
import { createOpenAiProvider, createOpenRouterProvider } from './openai-compatible';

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

	if (connection.kind === 'api' && connection.provider === 'openai') {
		if (!connection.apiKey || !connection.model) return null;
		return createOpenAiProvider({
			apiKey: connection.apiKey,
			model: connection.model,
			baseUrl: connection.baseUrl
		});
	}

	if (connection.kind === 'api' && connection.provider === 'openrouter') {
		if (!connection.apiKey || !connection.model) return null;
		return createOpenRouterProvider({
			apiKey: connection.apiKey,
			model: connection.model,
			baseUrl: connection.baseUrl
		});
	}

	if (connection.kind === 'local' && connection.provider === 'ollama') {
		if (!connection.model) return null;
		return createOllamaProvider({
			model: connection.model,
			endpoint: connection.endpoint
		});
	}

	// cli — desktop shell follow-up
	return null;
}
