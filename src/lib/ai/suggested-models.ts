/** Suggested model ids for the AI setup wizard (non-Gemini). */

export const CURSOR_CLI_SUGGESTED_MODELS = [
	{
		id: 'auto',
		label: 'Auto',
		note: 'Default — Cursor picks a model for the task'
	},
	{
		id: 'composer-2.5',
		label: 'Composer 2.5',
		note: 'Cursor coding model; strong for structured JSON'
	},
	{
		id: 'gpt-5.6-medium',
		label: 'GPT-5.6 Medium',
		note: 'OpenAI via Cursor; check agent --list-models for variants'
	},
	{
		id: 'claude-opus-5.5-medium',
		label: 'Claude Opus 5.5',
		note: 'Anthropic via Cursor when enabled on your plan'
	}
] as const;

export const GEMINI_CLI_SUGGESTED_MODELS = [
	{
		id: 'gemini-2.5-flash',
		label: 'Gemini 2.5 Flash',
		note: 'Typical Gemini CLI default for fast JSON'
	},
	{
		id: 'gemini-2.5-pro',
		label: 'Gemini 2.5 Pro',
		note: 'Higher quality when the CLI session allows it'
	}
] as const;

export const CLAUDE_CODE_SUGGESTED_MODELS = [
	{
		id: 'sonnet',
		label: 'Sonnet',
		note: 'Claude Code alias — check claude --help for current ids'
	},
	{
		id: 'opus',
		label: 'Opus',
		note: 'Higher quality Claude Code alias'
	}
] as const;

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
		case 'cursor-cli':
			return [...CURSOR_CLI_SUGGESTED_MODELS];
		case 'gemini-cli':
			return [...GEMINI_CLI_SUGGESTED_MODELS];
		case 'claude-code':
			return [...CLAUDE_CODE_SUGGESTED_MODELS];
		default:
			return [];
	}
}
