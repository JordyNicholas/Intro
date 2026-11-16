/**
 * Classify CLI spawn/exit failures and redact paths in wizard/provider detail.
 */

export type CliErrorSummary = { en: string; pt: string };

export type CliFailure = {
	code: string;
	message: string;
	summary: CliErrorSummary;
	detail?: string;
	errno?: string;
};

const NOT_FOUND: CliErrorSummary = {
	en: 'CLI not found on PATH. Paste the full binary path into the wizard.',
	pt: 'CLI não encontrado no PATH. Cole o caminho completo do binário no assistente.'
};

const WORKSPACE_TRUST: CliErrorSummary = {
	en: 'Cursor CLI needs workspace trust. Update the CLI (it supports --trust) or run it once in a terminal and accept the trust prompt.',
	pt: 'O Cursor CLI pede confiança na pasta. Atualize o CLI (ele aceita --trust) ou rode-o no terminal e aceite o aviso de confiança.'
};

const GENERIC: CliErrorSummary = {
	en: 'The CLI started but failed. Check the provider response below.',
	pt: 'O CLI iniciou, mas falhou. Veja a resposta do provedor abaixo.'
};

const TIMEOUT: CliErrorSummary = {
	en: 'The CLI timed out. Retry, or try a faster model.',
	pt: 'O CLI estourou o tempo. Tente de novo ou use um modelo mais rápido.'
};

export function looksLikeWorkspaceTrust(text: string): boolean {
	const folded = text.replace(/\s+/g, ' ');
	return (
		/workspace trust required/i.test(folded) ||
		/do you trust the contents of this directory/i.test(folded)
	);
}

export function stripCliTracing(text: string): string {
	return text
		.split(/\r?\n/)
		.filter((line) => !/cursor-retrieval:\s*tracing\b/i.test(line))
		.join('\n')
		.trim();
}

function replacePath(text: string, root: string, token: string): string {
	const trimmed = root.replace(/[/\\]+$/, '');
	if (trimmed.length < 2) return text;
	const variants = [trimmed, trimmed.replaceAll('\\', '/'), trimmed.replaceAll('/', '\\')];
	let out = text;
	for (const variant of new Set(variants)) {
		if (variant.length < 2) continue;
		out = out.split(variant).join(token);
	}
	return out;
}

export function maskCliDetail(
	text: string,
	opts: { repoRoot?: string; cwd?: string } = {}
): string {
	let out = stripCliTracing(text);
	for (const root of [opts.repoRoot, opts.cwd]) {
		if (root) out = replacePath(out, root, '<repo>');
	}
	out = out.replace(/\b[A-Za-z]:\\Users\\[^\\/\r\n]+/gi, (m) => `${m.slice(0, 2)}\\Users\\<user>`);
	out = out.replace(/\/home\/[^/\s]+/g, '/home/<user>');
	out = out.replace(/\/Users\/[^/\s]+/g, '/Users/<user>');
	return out.trim();
}

export function summaryForCliCode(code: string): CliErrorSummary {
	if (code === 'cli_workspace_trust') return WORKSPACE_TRUST;
	if (code === 'timeout') return TIMEOUT;
	if (code === 'cli_not_found' || code === 'ENOENT') return NOT_FOUND;
	return GENERIC;
}

function failure(code: string, summary: CliErrorSummary, detail?: string): CliFailure {
	const masked = detail ? maskCliDetail(detail, { repoRoot: process.cwd() }) : undefined;
	return { code, message: summary.en, summary, detail: masked || undefined };
}

/** Spawn `error` event — only ENOENT is “CLI not found”. */
export function cliFailureFromSpawnError(err: unknown, binary: string): CliFailure {
	const rec = err && typeof err === 'object' ? (err as { code?: unknown; message?: unknown }) : {};
	const errno = typeof rec.code === 'string' ? rec.code : '';
	const raw = rec.message != null ? String(rec.message) : String(err);
	if (errno === 'ENOENT') {
		return {
			...failure('unreachable', NOT_FOUND, `CLI not found on PATH (${binary}): ${raw}`),
			errno: 'ENOENT'
		};
	}
	return failure('unreachable', GENERIC, `CLI failed to start (${binary}): ${raw}`);
}

/** Non-zero exit — trust vs generic. Never labeled as missing binary. */
export function cliFailureFromExit(input: {
	binary: string;
	exitCode: number | null;
	stdout: string;
	stderr: string;
}): CliFailure {
	const combined = `${input.stdout}\n${input.stderr}`.trim();
	const snippet = combined.slice(0, 1_200) || `CLI exited with code ${input.exitCode ?? 'unknown'}`;
	if (looksLikeWorkspaceTrust(combined)) {
		return failure('cli_workspace_trust', WORKSPACE_TRUST, snippet);
	}
	return failure('unreachable', GENERIC, snippet);
}

export function isEnoentFailure(error: unknown): boolean {
	if (!error || typeof error !== 'object') return false;
	const rec = error as { code?: unknown; errno?: unknown; detail?: unknown; message?: unknown };
	if (rec.errno === 'ENOENT' || rec.code === 'ENOENT') return true;
	const text = `${String(rec.message ?? '')}\n${String(rec.detail ?? '')}`;
	return /\bENOENT\b/.test(text);
}

export function isWorkspaceTrustFailure(error: unknown): boolean {
	if (!error || typeof error !== 'object') return false;
	const rec = error as { code?: unknown };
	return rec.code === 'cli_workspace_trust';
}

export function throwCliFailure(failureValue: CliFailure): never {
	throw Object.assign(new Error(failureValue.message), failureValue);
}

export function cliFailureFromUnknown(error: unknown): CliFailure {
	if (error && typeof error === 'object') {
		const rec = error as Partial<CliFailure> & { rawText?: string };
		if (typeof rec.code === 'string' && typeof rec.message === 'string' && rec.summary) {
			return {
				code: rec.code,
				message: rec.message,
				summary: rec.summary,
				detail: rec.detail,
				errno: rec.errno
			};
		}
		const code =
			typeof rec.code === 'string' && rec.code !== 'cli_not_found' ? rec.code : 'unreachable';
		const summary =
			rec.summary ?? summaryForCliCode(typeof rec.errno === 'string' ? rec.errno : code);
		const message =
			typeof rec.message === 'string' && rec.message.trim() ? rec.message : summary.en;
		const raw = rec.detail ?? rec.rawText;
		return {
			code,
			message,
			summary,
			detail: raw ? maskCliDetail(String(raw), { repoRoot: process.cwd() }) : undefined,
			errno: rec.errno
		};
	}
	return failure('unreachable', GENERIC, String(error));
}

/** Prefer a found-binary failure (trust) over a later PATH miss. */
export function aggregateCliFailures(candidates: string[], errors: unknown[]): CliFailure {
	const failures = errors.map((err) => cliFailureFromUnknown(err));
	const trust = failures.find((item) => item.code === 'cli_workspace_trust');
	if (trust) return trust;
	if (errors.length && errors.every(isEnoentFailure)) {
		const parts = candidates.map((name, i) => {
			const err = errors[i];
			const msg = err instanceof Error ? err.message : String(err ?? 'failed');
			return `${name}: ${msg}`;
		});
		return failure(
			'unreachable',
			NOT_FOUND,
			`CLI not found on PATH for the Intro server (tried ${candidates.join(', ')}). ` +
				`In a terminal that can run the CLI, copy the full path into the wizard Binary path field ` +
				`(PowerShell: (Get-Command agent).Source). Details: ${parts.join(' | ')}`
		);
	}
	const first = failures[0] ?? failure('unreachable', GENERIC);
	const parts = candidates.map(
		(name, i) => `${name}: ${failures[i]?.detail ?? failures[i]?.message ?? 'failed'}`
	);
	return failure(first.code, first.summary, parts.join(' | '));
}
