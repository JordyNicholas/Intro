import type { AiConnection, LlmProvider } from '$lib/domain/ai-connection';
import { readDesktopCapabilities } from '$lib/desktop/capabilities';
import { createCliProvider } from './cli-provider';
import { createGeminiProvider } from './gemini';
import { createNoopProvider } from './noop';
import { createOllamaProvider } from './ollama';
import { createOpenAiProvider, createOpenRouterProvider } from './openai-compatible';
import { withJsonRepair } from './with-json-repair';
import { validApiBaseUrl } from './provider-http';

function wrap(provider: LlmProvider): LlmProvider {
	return withJsonRepair(provider);
}

export function resolveProvider(connection: AiConnection): LlmProvider | null {
	if (connection.kind === 'manual' || connection.status === 'manual') {
		return null;
	}

	if (connection.kind === 'api' && !validApiBaseUrl(connection.baseUrl, connection.apiKey))
		return null;
	if (connection.kind === 'local' && !validApiBaseUrl(connection.endpoint)) return null;

	if (connection.provider === 'noop') {
		return wrap(createNoopProvider());
	}

	if (connection.kind === 'api' && connection.provider === 'gemini') {
		if (!connection.apiKey || !connection.model) return null;
		return wrap(
			createGeminiProvider({
				apiKey: connection.apiKey,
				model: connection.model,
				baseUrl: connection.baseUrl
			})
		);
	}

	if (connection.kind === 'api' && connection.provider === 'openai') {
		if (!connection.apiKey || !connection.model) return null;
		return wrap(
			createOpenAiProvider({
				apiKey: connection.apiKey,
				model: connection.model,
				baseUrl: connection.baseUrl
			})
		);
	}

	if (connection.kind === 'api' && connection.provider === 'openrouter') {
		if (!connection.apiKey || !connection.model) return null;
		return wrap(
			createOpenRouterProvider({
				apiKey: connection.apiKey,
				model: connection.model,
				baseUrl: connection.baseUrl
			})
		);
	}

	if (connection.kind === 'local' && connection.provider === 'ollama') {
		if (!connection.model) return null;
		return wrap(
			createOllamaProvider({
				model: connection.model,
				endpoint: connection.endpoint
			})
		);
	}

	if (connection.kind === 'cli') {
		const caps = readDesktopCapabilities();
		if (!caps.cliAllowed) return null;
		return wrap(
			createCliProvider({
				id: connection.provider,
				binaryPath: connection.binaryPath,
				model: connection.model,
				allowExternal: connection.allowExternal
			})
		);
	}

	return null;
}
