/** Suggested model ids for the AI setup wizard (non-Gemini). */

export const OPENAI_SUGGESTED_MODELS = [
	{
		id: 'gpt-4.1-mini',
		label: 'GPT-4.1 Mini',
		note: 'Default — fast and inexpensive for structured JSON'
	},
	{
		id: 'gpt-4.1',
		label: 'GPT-4.1',
		note: 'Higher quality when cost allows'
	},
	{
		id: 'gpt-4o-mini',
		label: 'GPT-4o Mini',
		note: 'Widely available; good free-tier alternative'
	}
] as const;

export const OPENROUTER_SUGGESTED_MODELS = [
	{
		id: 'openai/gpt-4.1-mini',
		label: 'OpenAI GPT-4.1 Mini',
		note: 'Default via OpenRouter'
	},
	{
		id: 'google/gemini-2.5-flash',
		label: 'Gemini Flash (via OpenRouter)',
		note: 'Use if you already have an OpenRouter key'
	},
	{
		id: 'meta-llama/llama-3.3-70b-instruct',
		label: 'Llama 3.3 70B',
		note: 'Open-weight option on OpenRouter'
	}
] as const;

export const OLLAMA_SUGGESTED_MODELS = [
	{
		id: 'llama3.2',
		label: 'Llama 3.2',
		note: 'Default — pull with ollama pull llama3.2'
	},
	{
		id: 'mistral',
		label: 'Mistral',
		note: 'ollama pull mistral'
	},
	{
		id: 'qwen2.5',
		label: 'Qwen 2.5',
		note: 'Strong JSON following; ollama pull qwen2.5'
	}
] as const;

export type SuggestedModel = { id: string; label: string; note: string };

export function suggestedModelsFor(provider: string | null): SuggestedModel[] {
	switch (provider) {
		case 'openai':
			return [...OPENAI_SUGGESTED_MODELS];
		case 'openrouter':
			return [...OPENROUTER_SUGGESTED_MODELS];
		case 'ollama':
			return [...OLLAMA_SUGGESTED_MODELS];
		default:
			return [];
	}
}
