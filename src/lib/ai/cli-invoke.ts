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
 * The prompt is written to stdin (never argv) so Windows cmd.exe quoting cannot
 * strip double quotes or mangle newlines / non-ASCII.
 */
export function buildCliArgs(provider: string, model: string | undefined): string[] {
	const trimmedModel = model?.trim();
	switch (provider) {
		case 'cursor-cli': {
			// Print mode + ask mode: no file edits. Prefer json envelope so we can
			// read `.result` reliably (text mode often returns prose without JSON).
			// `--trust` is the documented headless flag that skips the workspace
			// trust prompt (https://cursor.com/docs/cli/reference/parameters).
			// Prompt is on stdin when no positional prompt is supplied.
			const args = ['-p', '--trust', '--output-format', 'json', '--mode', 'ask'];
			if (trimmedModel) args.push('--model', trimmedModel);
			return args;
		}
		case 'claude-code': {
			const args = ['-p'];
			if (trimmedModel) args.push('--model', trimmedModel);
			return args;
		}
		case 'gemini-cli':
		default: {
			// `echo prompt | gemini` / `echo prompt | gemini -m id` — stdin is the prompt.
			return trimmedModel ? ['-m', trimmedModel] : [];
		}
	}
}

/**
 * Cursor `--output-format json` wraps the assistant text in `{ type, result, ... }`.
 * Return the inner `result` string when present; otherwise return stdout unchanged.
 */
export function unwrapCliStdout(provider: string, stdout: string): string {
	const cleaned = stripAnsi(stdout).trim();
	if (provider !== 'cursor-cli') return cleaned;

	const start = cleaned.indexOf('{');
	const end = cleaned.lastIndexOf('}');
	if (start === -1 || end < start) return cleaned;
	const slice = cleaned.slice(start, end + 1);

	try {
		const envelope = JSON.parse(slice) as {
			type?: string;
			is_error?: boolean;
			result?: unknown;
		};
		const looksLikeEnvelope =
			envelope &&
			typeof envelope === 'object' &&
			'result' in envelope &&
			(envelope.type === 'result' || typeof envelope.is_error === 'boolean');
		if (looksLikeEnvelope) {
			if (envelope.is_error) {
				const msg =
					typeof envelope.result === 'string' && envelope.result.trim()
						? envelope.result.trim()
						: 'Cursor CLI returned an error result.';
				throw Object.assign(new Error(msg), { code: 'unreachable' });
			}
			if (typeof envelope.result === 'string') return envelope.result;
			if (envelope.result != null) return JSON.stringify(envelope.result);
		}
	} catch (error) {
		if (error instanceof Error && (error as Error & { code?: string }).code === 'unreachable') {
			throw error;
		}
		/* not a Cursor print envelope — fall through */
	}
	return cleaned;
}

/** Args to list models for a CLI provider (when supported). */
export function buildListModelsArgs(provider: string): string[] | null {
	if (provider === 'cursor-cli') {
		return ['--trust', '--list-models'];
	}
	return null;
}

/** Strip ANSI color sequences so parsers stay reliable under FORCE_COLOR=1. */
export function stripAnsi(text: string): string {
	// ESC via fromCharCode: a regex literal or `\\x1b` in `RegExp()` trips no-control-regex.
	return text.replace(new RegExp(`${String.fromCharCode(0x1b)}\\[[0-9;]*m`, 'g'), '');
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
