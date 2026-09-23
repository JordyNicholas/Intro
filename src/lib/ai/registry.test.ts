import { afterEach, describe, expect, it, vi } from 'vitest';
import { resolveProvider } from './registry';
import type { AiConnection } from '$lib/domain/ai-connection';

describe('resolveProvider', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('resolves openai / openrouter / ollama', () => {
		const openai: AiConnection = {
			kind: 'api',
			provider: 'openai',
			apiKey: 'sk',
			model: 'gpt-4.1-mini',
			status: 'ready'
		};
		expect(resolveProvider(openai)?.id).toBe('openai');

		const openrouter: AiConnection = {
			kind: 'api',
			provider: 'openrouter',
			apiKey: 'or',
			model: 'openai/gpt-4.1-mini',
			status: 'ready'
		};
		expect(resolveProvider(openrouter)?.id).toBe('openrouter');

		const ollama: AiConnection = {
			kind: 'local',
			provider: 'ollama',
			model: 'llama3.2',
			endpoint: 'http://127.0.0.1:11434',
			status: 'ready'
		};
		expect(resolveProvider(ollama)?.id).toBe('ollama');
	});

	it('returns null for manual and incomplete api', () => {
		expect(
			resolveProvider({
				kind: 'manual',
				provider: 'manual',
				status: 'manual'
			})
		).toBeNull();
		expect(
			resolveProvider({
				kind: 'api',
				provider: 'openai',
				model: 'gpt-4.1-mini',
				status: 'ready'
			})
		).toBeNull();
	});
});
