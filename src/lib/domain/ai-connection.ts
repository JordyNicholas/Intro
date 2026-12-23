/** Domain types for AI connection — see docs/reference/ai-connection.md */

export type AiKind = 'api' | 'local' | 'cli' | 'manual';

export type AiConnectionStatus = 'ready' | 'needs_setup' | 'manual';

export type AiConnection = {
	kind: AiKind;
	provider: string;
	model?: string;
	baseUrl?: string;
	endpoint?: string;
	binaryPath?: string;
	allowExternal?: boolean;
	/** Present only in memory / local vault — never log */
	apiKey?: string;
	secretRef?: string;
	testedAt?: string;
	status: AiConnectionStatus;
};

export type ConnectionTestSummary = { en: string; pt: string };

export type ConnectionTestResult =
	| { ok: true; latencyMs: number; model: string }
	| {
			ok: false;
			code: string;
			/** English summary — field the wizard already renders. */
			message: string;
			summary?: ConnectionTestSummary;
			detail?: string;
	  };

export type LlmMessage = {
	role: 'system' | 'user' | 'assistant';
	content: string;
};

export type CompleteJsonInput = {
	messages: LlmMessage[];
	/** JSON Schema object describing the expected payload */
	schema: Record<string, unknown>;
	timeoutMs?: number;
	/** Caller abort (route `request.signal`). Timeouts stay on `withTimeout`. */
	signal?: AbortSignal;
	/** When true, `withJsonRepair` must not retry — the caller owns the single repair. */
	skipRepair?: boolean;
};

export interface LlmProvider {
	id: string;
	/** Adapter's own default, exposed so retries share it instead of resetting it. */
	defaultTimeoutMs?: number;
	completeJson<T>(input: CompleteJsonInput): Promise<T>;
}

export const STORAGE_KEY = 'intro-ai-connection-v1';

export const PROVIDERS_BY_KIND: Record<
	Exclude<AiKind, 'manual'>,
	{ id: string; label: string; desktopOnly?: boolean }[]
> = {
	api: [
		{ id: 'gemini', label: 'Google Gemini' },
		{ id: 'openai', label: 'OpenAI' },
		{ id: 'openrouter', label: 'OpenRouter' }
	],
	local: [{ id: 'ollama', label: 'Ollama' }],
	cli: [
		{ id: 'gemini-cli', label: 'Gemini CLI', desktopOnly: true },
		{ id: 'cursor-cli', label: 'Cursor CLI', desktopOnly: true },
		{ id: 'claude-code', label: 'Claude Code CLI', desktopOnly: true }
	]
};

export const DEFAULT_MODELS: Record<string, string> = {
	/** Matches Google AI Studio sample curl — see docs/reference/ai-integration.md */
	gemini: 'gemini-flash-latest',
	openai: 'gpt-4.1-mini',
	openrouter: 'openai/gpt-4.1-mini',
	ollama: 'llama3.2',
	'gemini-cli': 'gemini-2.5-flash',
	'cursor-cli': 'auto',
	'claude-code': 'sonnet'
};

export const DEFAULT_ENDPOINTS: Record<string, string> = {
	ollama: 'http://127.0.0.1:11434'
};

/** Default API base URLs (wizard “Base URL” left blank → these). */
export const DEFAULT_API_BASE_URLS: Record<string, string> = {
	openai: 'https://api.openai.com/v1',
	openrouter: 'https://openrouter.ai/api/v1',
	gemini: 'https://generativelanguage.googleapis.com/v1beta'
};
