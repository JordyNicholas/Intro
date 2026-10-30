import { spawn } from 'node:child_process';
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
	stdin?: string;
};

/**
 * Spawn a CLI binary with args. Rejects with `{ code }` on timeout / missing binary / non-zero exit.
 * On Windows, resolves PATH (including common Cursor install dirs) and runs `.cmd` shims via cmd.exe.
 * Prompt text is written to stdin (utf8), never placed on argv.
 */
export function runCliProcess(
	binary: string,
	args: string[],
	timeoutMs: number,
	env: NodeJS.ProcessEnv = process.env,
	options: RunCliProcessOptions = {}
): Promise<RunCliResult> {
	return new Promise((resolve, reject) => {
		const enriched = enrichCliEnv(env);
		const target = buildSpawnTarget(binary, args, enriched);
		const hasStdin = options.stdin != null;
		const child = spawn(target.command, target.args, {
			stdio: [hasStdin ? 'pipe' : 'ignore', 'pipe', 'pipe'],
			shell: target.shell,
			windowsHide: true,
			windowsVerbatimArguments: target.windowsVerbatimArguments,
			env: {
				...enriched,
				// Avoid ANSI-colored --list-models / print output breaking parsers.
				NO_COLOR: enriched.NO_COLOR ?? '1',
				FORCE_COLOR: '0'
			}
		});
		let stdout = Buffer.alloc(0);
		let stderr = Buffer.alloc(0);
		const timer = setTimeout(() => {
			child.kill('SIGKILL');
			reject(Object.assign(new Error(`CLI timed out after ${timeoutMs}ms.`), { code: 'timeout' }));
		}, timeoutMs);

		child.stdout.on('data', (chunk: Buffer) => {
			stdout = Buffer.concat([stdout, chunk]);
		});
		child.stderr.on('data', (chunk: Buffer) => {
			stderr = Buffer.concat([stderr, chunk]);
		});
		if (hasStdin) {
			child.stdin?.on('error', () => {
				// EPIPE if the CLI exits before consuming stdin.
			});
			child.stdin?.end(options.stdin, 'utf8');
		}
		child.on('error', (err) => {
			clearTimeout(timer);
			reject(
				Object.assign(new Error(`CLI not reachable (${binary}): ${err.message}`), {
					code: 'unreachable'
				})
			);
		});
		child.on('close', (code) => {
			clearTimeout(timer);
			if (code !== 0) {
				reject(
					Object.assign(
						new Error(stderr.toString('utf8').slice(0, 300) || `CLI exited with code ${code}`),
						{ code: 'unreachable' }
					)
				);
				return;
			}
			resolve({ binary, stdout: stdout.toString('utf8'), stderr: stderr.toString('utf8') });
		});
	});
}

function candidateBinaries(provider: string, binaryPath?: string): string[] {
	const explicit = binaryPath?.trim();
	if (explicit) return [explicit];
	const primary = defaultBinaryFor(provider);
	const fallbacks = CLI_BINARY_FALLBACKS[provider] ?? [];
	return [primary, ...fallbacks.filter((b) => b !== primary)];
}

function aggregateCliErrors(candidates: string[], errors: unknown[]): Error {
	const parts = candidates.map((name, i) => {
		const err = errors[i];
		const msg = err instanceof Error ? err.message : String(err ?? 'failed');
		return `${name}: ${msg}`;
	});
	return Object.assign(
		new Error(
			`CLI not found on PATH for the Intro server (tried ${candidates.join(', ')}). ` +
				`In a terminal that can run the CLI, copy the full path into the wizard Binary path field ` +
				`(PowerShell: (Get-Command agent).Source). Details: ${parts.join(' | ')}`
		),
		{ code: 'unreachable' }
	);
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
	throw aggregateCliErrors(candidates, errors);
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
	throw aggregateCliErrors(candidates, errors);
}
