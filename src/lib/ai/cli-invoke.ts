/**
 * Shared CLI invoke helpers — binary defaults, headless args, and model-list parsing.
 * Used by `/api/ai/cli-complete` and `/api/ai/cli-models`.
 */

export const CLI_DEFAULT_BINARIES: Record<string, string> = {
	'gemini-cli': 'gemini',
	'cursor-cli': 'agent',
	'claude-code': 'claude'
};

/** Known alternate binaries when the primary is missing from PATH. */
export const CLI_BINARY_FALLBACKS: Record<string, string[]> = {
	'cursor-cli': ['cursor-agent']
};

export function defaultBinaryFor(provider: string): string {
	return CLI_DEFAULT_BINARIES[provider] ?? provider;
}

/**
 * Build non-interactive argv for a provider CLI.
 * Prompt is always passed as an argument (never on stdin) so adapters stay consistent.
 */
export function buildCliArgs(
	provider: string,
	model: string | undefined,
	prompt: string
): string[] {
	const trimmedModel = model?.trim();
	switch (provider) {
		case 'cursor-cli': {
			// Print mode + ask mode: return text without applying file edits.
			// See https://cursor.com/docs/cli/headless
			const args = ['-p', '--output-format', 'text', '--mode', 'ask'];
			if (trimmedModel) args.push('--model', trimmedModel);
			args.push(prompt);
			return args;
		}
		case 'claude-code': {
			const args = ['-p'];
			if (trimmedModel) args.push('--model', trimmedModel);
			args.push(prompt);
			return args;
		}
		case 'gemini-cli':
		default: {
			return trimmedModel ? ['-m', trimmedModel, '-p', prompt] : ['-p', prompt];
		}
	}
}

/** Args to list models for a CLI provider (when supported). */
export function buildListModelsArgs(provider: string): string[] | null {
	if (provider === 'cursor-cli') {
		return ['--list-models'];
	}
	return null;
}

/** Strip ANSI color sequences so parsers stay reliable under FORCE_COLOR=1. */
export function stripAnsi(text: string): string {
	return text.replace(/\u001b\[[0-9;]*m/g, '');
}

export type CliListedModel = { id: string; label: string };

/**
 * Parse `agent --list-models` output (`id - Display Name` lines).
 * Ignores headers and blank lines.
 */
export function parseCursorModelList(stdout: string): CliListedModel[] {
	const clean = stripAnsi(stdout);
	const models: CliListedModel[] = [];
	const seen = new Set<string>();
	for (const rawLine of clean.split(/\r?\n/)) {
		const line = rawLine.trim();
		if (!line) continue;
		// "id - Display Name" or "id — Display Name"
		const match = line.match(/^([a-zA-Z0-9][\w./:@+-]*)\s+[-–—]\s+(.+)$/);
		if (!match) continue;
		const id = match[1]!.trim();
		const label = match[2]!.trim();
		if (!id || seen.has(id)) continue;
		// Skip obvious header words
		if (/^(model|available|name)$/i.test(id)) continue;
		seen.add(id);
		models.push({ id, label: label || id });
	}
	return models;
}
