import { spawn } from 'node:child_process';
import {
	buildCliArgs,
	buildListModelsArgs,
	CLI_BINARY_FALLBACKS,
	defaultBinaryFor,
	parseCursorModelList,
	type CliListedModel
} from './cli-invoke';

export type RunCliResult = { binary: string; stdout: string; stderr: string };

/**
 * Spawn a CLI binary with args. Rejects with `{ code }` on timeout / missing binary / non-zero exit.
 */
export function runCliProcess(
	binary: string,
	args: string[],
	timeoutMs: number,
	env: NodeJS.ProcessEnv = process.env
): Promise<RunCliResult> {
	return new Promise((resolve, reject) => {
		const child = spawn(binary, args, {
			stdio: ['ignore', 'pipe', 'pipe'],
			env: {
				...env,
				// Avoid ANSI-colored --list-models / print output breaking parsers.
				NO_COLOR: env.NO_COLOR ?? '1',
				FORCE_COLOR: '0'
			}
		});
		let stdout = '';
		let stderr = '';
		const timer = setTimeout(() => {
			child.kill('SIGKILL');
			reject(Object.assign(new Error(`CLI timed out after ${timeoutMs}ms.`), { code: 'timeout' }));
		}, timeoutMs);

		child.stdout.on('data', (chunk: Buffer) => {
			stdout += chunk.toString('utf8');
		});
		child.stderr.on('data', (chunk: Buffer) => {
			stderr += chunk.toString('utf8');
		});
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
					Object.assign(new Error(stderr.slice(0, 300) || `CLI exited with code ${code}`), {
						code: 'unreachable'
					})
				);
				return;
			}
			resolve({ binary, stdout, stderr });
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
	const args = buildCliArgs(input.provider, input.model, input.prompt);
	const candidates = candidateBinaries(input.provider, input.binaryPath);
	let lastError: unknown;
	for (const binary of candidates) {
		try {
			const result = await runCliProcess(binary, args, timeoutMs);
			return result.stdout;
		} catch (error) {
			lastError = error;
		}
	}
	throw lastError instanceof Error
		? lastError
		: Object.assign(new Error('CLI invoke failed.'), { code: 'unreachable' });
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
	let lastError: unknown;
	for (const binary of candidates) {
		try {
			const result = await runCliProcess(binary, listArgs, timeoutMs);
			const models = parseCursorModelList(result.stdout);
			return { binary: result.binary, models };
		} catch (error) {
			lastError = error;
		}
	}
	throw lastError instanceof Error
		? lastError
		: Object.assign(new Error('Could not list CLI models.'), { code: 'unreachable' });
}
