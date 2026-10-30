import { spawn, type ChildProcess } from 'node:child_process';
import { chmodSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
	aggregateCliFailures,
	cliFailureFromExit,
	cliFailureFromSpawnError,
	throwCliFailure
} from './cli-error';
import {
	buildCliArgs,
	buildListModelsArgs,
	CLI_BINARY_FALLBACKS,
	defaultBinaryFor,
	parseCursorModelList,
	unwrapCliStdout,
	type CliListedModel
} from './cli-invoke';
import { buildSpawnTarget, enrichCliEnv } from './cli-resolve';

export type RunCliResult = { binary: string; stdout: string; stderr: string };

export type RunCliProcessOptions = {
	env?: NodeJS.ProcessEnv;
	cwd?: string;
	spawnFn?: typeof spawn;
	stdin?: string;
	platform?: NodeJS.Platform;
};

/** Per-run empty folder so Cursor CLI does not treat the Intro repo as the workspace. */
export function createCliWorkspace(): string {
	const dir = mkdtempSync(join(tmpdir(), 'intro-cli-'));
	try {
		chmodSync(dir, 0o700);
	} catch {
		// Windows ignores POSIX modes.
	}
	return dir;
}

function removeCliWorkspace(dir: string): void {
	try {
		rmSync(dir, { recursive: true, force: true });
	} catch {
		// Best-effort; tests assert the directory is gone after settle.
	}
}

/**
 * Spawn a CLI binary with args. Rejects with `{ code, summary, detail }` on
 * timeout / missing binary (ENOENT only) / workspace trust / other non-zero exit.
 * On Windows, resolves PATH (including common Cursor install dirs) and runs `.cmd` shims via cmd.exe.
 * Completion prompts are written to stdin (utf8), never placed on argv.
 */
export async function runCliProcess(
	binary: string,
	args: string[],
	timeoutMs: number,
	env: NodeJS.ProcessEnv = process.env,
	options: RunCliProcessOptions = {}
): Promise<RunCliResult> {
	const createdCwd = options.cwd ? null : createCliWorkspace();
	const cwd = options.cwd ?? createdCwd!;
	try {
		return await new Promise((resolve, reject) => {
			const enriched = enrichCliEnv(options.env ?? env);
			const target = buildSpawnTarget(binary, args, enriched, options.platform ?? process.platform);
			const spawnFn = options.spawnFn ?? spawn;
			const hasStdin = options.stdin != null;
			const child: ChildProcess = spawnFn(target.command, target.args, {
				stdio: [hasStdin ? 'pipe' : 'ignore', 'pipe', 'pipe'],
				shell: target.shell,
				windowsHide: true,
				windowsVerbatimArguments: target.windowsVerbatimArguments,
				cwd,
				env: {
					...enriched,
					// Avoid ANSI-colored --list-models / print output breaking parsers.
					NO_COLOR: enriched.NO_COLOR ?? '1',
					FORCE_COLOR: '0'
				}
			});
			const stdoutChunks: Buffer[] = [];
			const stderrChunks: Buffer[] = [];
			const stdoutStream = child.stdout;
			const stderrStream = child.stderr;
			const stdinStream = child.stdin;
			let settled = false;
			const finish = (fn: () => void) => {
				if (settled) return;
				settled = true;
				clearTimeout(timer);
				fn();
			};
			const timer = setTimeout(() => {
				child.kill('SIGKILL');
				finish(() =>
					reject(
						Object.assign(new Error(`CLI timed out after ${timeoutMs}ms.`), {
							code: 'timeout',
							summary: {
								en: 'The CLI timed out. Retry, or try a faster model.',
								pt: 'O CLI estourou o tempo. Tente de novo ou use um modelo mais rápido.'
							}
						})
					)
				);
			}, timeoutMs);

			if (stdoutStream) {
				stdoutStream.on('data', (chunk: string | Buffer) => {
					stdoutChunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
				});
			}
			if (stderrStream) {
				stderrStream.on('data', (chunk: string | Buffer) => {
					stderrChunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
				});
			}
			if (hasStdin && stdinStream) {
				stdinStream.on('error', () => {
					// EPIPE if the CLI exits before consuming stdin.
				});
				stdinStream.end(options.stdin, 'utf8');
			}
			child.on('error', (err) => {
				finish(() => {
					try {
						throwCliFailure(cliFailureFromSpawnError(err, binary));
					} catch (failure) {
						reject(failure);
					}
				});
			});
			child.on('close', (code) => {
				const stdout = Buffer.concat(stdoutChunks).toString('utf8');
				const stderr = Buffer.concat(stderrChunks).toString('utf8');
				finish(() => {
					if (code !== 0) {
						try {
							throwCliFailure(cliFailureFromExit({ binary, exitCode: code, stdout, stderr }));
						} catch (failure) {
							reject(failure);
						}
						return;
					}
					resolve({ binary, stdout, stderr });
				});
			});
		});
	} finally {
		if (createdCwd) removeCliWorkspace(createdCwd);
	}
}

function candidateBinaries(provider: string, binaryPath?: string): string[] {
	const explicit = binaryPath?.trim();
	if (explicit) return [explicit];
	const primary = defaultBinaryFor(provider);
	const fallbacks = CLI_BINARY_FALLBACKS[provider] ?? [];
	return [primary, ...fallbacks.filter((b) => b !== primary)];
}

/**
 * Resolve binary (PATH / optional path / fallbacks) and run a completion prompt.
 */
export async function invokeCliComplete(input: {
	provider: string;
	binaryPath?: string;
	model?: string;
	prompt: string;
	timeoutMs?: number;
}): Promise<string> {
	const timeoutMs = input.timeoutMs ?? 60_000;
	const args = buildCliArgs(input.provider, input.model);
	const candidates = candidateBinaries(input.provider, input.binaryPath);
	const errors: unknown[] = [];
	for (const binary of candidates) {
		try {
			const result = await runCliProcess(binary, args, timeoutMs, process.env, {
				stdin: input.prompt
			});
			return unwrapCliStdout(input.provider, result.stdout);
		} catch (error) {
			errors.push(error);
		}
	}
	throwCliFailure(aggregateCliFailures(candidates, errors));
}

/**
 * List models from a CLI that supports it (currently Cursor Agent).
 */
export async function listCliModels(input: {
	provider: string;
	binaryPath?: string;
	timeoutMs?: number;
}): Promise<{ binary: string; models: CliListedModel[] }> {
	const listArgs = buildListModelsArgs(input.provider);
	if (!listArgs) {
		throw Object.assign(
			new Error(`Provider ${input.provider} does not support listing models via CLI.`),
			{ code: 'unsupported' }
		);
	}
	const timeoutMs = input.timeoutMs ?? 20_000;
	const candidates = candidateBinaries(input.provider, input.binaryPath);
	const errors: unknown[] = [];
	for (const binary of candidates) {
		try {
			const result = await runCliProcess(binary, listArgs, timeoutMs);
			const models = parseCursorModelList(result.stdout);
			return { binary: result.binary, models };
		} catch (error) {
			errors.push(error);
		}
	}
	throwCliFailure(aggregateCliFailures(candidates, errors));
}
