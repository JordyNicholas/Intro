import { EventEmitter } from 'node:events';
import { existsSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { buildCliArgs } from './cli-invoke';
import { runCliProcess } from './cli-spawn';

type SpawnFn = typeof spawn;

function fakeChild(opts: {
	exitCode?: number | null;
	stdout?: string;
	stderr?: string;
	error?: NodeJS.ErrnoException;
	echoStdin?: boolean;
}) {
	const child = new EventEmitter() as EventEmitter & {
		stdout: EventEmitter;
		stderr: EventEmitter;
		stdin: EventEmitter & {
			end: (data?: string | Buffer, encoding?: BufferEncoding) => void;
		};
		kill: () => void;
	};
	child.stdout = new EventEmitter();
	child.stderr = new EventEmitter();
	const stdin = new EventEmitter() as EventEmitter & {
		end: (data?: string | Buffer, encoding?: BufferEncoding) => void;
	};
	stdin.end = (data?: string | Buffer, encoding?: BufferEncoding) => {
		if (!opts.echoStdin) return;
		queueMicrotask(() => {
			if (data != null) {
				const buf = typeof data === 'string' ? Buffer.from(data, encoding ?? 'utf8') : data;
				child.stdout.emit('data', buf);
			}
			child.emit('close', 0);
		});
	};
	child.stdin = stdin;
	child.kill = () => undefined;
	if (opts.echoStdin) return child;
	queueMicrotask(() => {
		if (opts.error) {
			child.emit('error', opts.error);
			child.emit('close', opts.error.code === 'ENOENT' ? 1 : (opts.exitCode ?? 1));
			return;
		}
		if (opts.stdout) child.stdout.emit('data', Buffer.from(opts.stdout));
		if (opts.stderr) child.stderr.emit('data', Buffer.from(opts.stderr));
		child.emit('close', opts.exitCode ?? 0);
	});
	return child;
}

describe('runCliProcess', () => {
	it('spawns in a dedicated cwd, not the repo', async () => {
		const cwd = '/tmp/intro-cli-workspace-test';
		let capturedCwd: string | undefined;
		const spawnFn: SpawnFn = ((...args: Parameters<SpawnFn>) => {
			capturedCwd = args[2]?.cwd as string | undefined;
			return fakeChild({ exitCode: 0, stdout: 'ok' }) as ReturnType<SpawnFn>;
		}) as SpawnFn;
		await runCliProcess('agent', ['--version'], 1_000, process.env, { cwd, spawnFn });
		expect(capturedCwd).toBe(cwd);
		expect(capturedCwd).not.toBe(process.cwd());
	});

	it('uses a unique 0700 cwd per run and removes it after success', async () => {
		const seen: string[] = [];
		const spawnFn: SpawnFn = ((...args: Parameters<SpawnFn>) => {
			const cwd = args[2]?.cwd as string;
			seen.push(cwd);
			expect(existsSync(cwd)).toBe(true);
			expect(cwd.startsWith(join(tmpdir(), 'intro-cli-'))).toBe(true);
			expect(cwd).not.toBe(process.cwd());
			if (process.platform !== 'win32') {
				expect(statSync(cwd).mode & 0o777).toBe(0o700);
			}
			return fakeChild({ exitCode: 0, stdout: 'ok' }) as ReturnType<SpawnFn>;
		}) as SpawnFn;
		await runCliProcess('agent', ['--version'], 1_000, process.env, { spawnFn });
		await runCliProcess('agent', ['--version'], 1_000, process.env, { spawnFn });
		expect(seen).toHaveLength(2);
		expect(seen[0]).not.toBe(seen[1]);
		for (const dir of seen) {
			expect(existsSync(dir)).toBe(false);
		}
	});

	it('removes the per-run cwd after failure', async () => {
		let captured: string | undefined;
		const spawnFn: SpawnFn = ((...args: Parameters<SpawnFn>) => {
			captured = args[2]?.cwd as string;
			expect(existsSync(captured)).toBe(true);
			return fakeChild({
				error: Object.assign(new Error('spawn agent ENOENT'), { code: 'ENOENT' })
			}) as ReturnType<SpawnFn>;
		}) as SpawnFn;
		await expect(
			runCliProcess('agent', ['-p'], 1_000, process.env, { spawnFn })
		).rejects.toMatchObject({ code: 'unreachable' });
		expect(captured).toBeTruthy();
		expect(existsSync(captured!)).toBe(false);
	});

	it('rejects ENOENT as not-found unreachable', async () => {
		const spawnFn: SpawnFn = (() =>
			fakeChild({
				error: Object.assign(new Error('spawn agent ENOENT'), { code: 'ENOENT' })
			}) as ReturnType<SpawnFn>) as SpawnFn;
		await expect(
			runCliProcess('agent', ['-p'], 1_000, process.env, { cwd: '/tmp/x', spawnFn })
		).rejects.toMatchObject({
			code: 'unreachable',
			errno: 'ENOENT'
		});
	});

	it('rejects workspace trust with cli_workspace_trust', async () => {
		const spawnFn: SpawnFn = (() =>
			fakeChild({
				exitCode: 1,
				stderr:
					'⚠ Workspace Trust Required\nDo you trust the contents of this directory? /home/alice/Intro'
			}) as ReturnType<SpawnFn>) as SpawnFn;
		await expect(
			runCliProcess('agent', ['-p'], 1_000, process.env, { cwd: '/tmp/x', spawnFn })
		).rejects.toMatchObject({
			code: 'cli_workspace_trust'
		});
	});

	it('echoes quotes, backslashes, newlines, and ç/ã/é byte-identical, including the win32 cmd path', async () => {
		const prompt = 'say "hello"\\C:\\temp\\x\nlinha com ç, ã e é';
		const echoCli = join(tmpdir(), `intro-echo-cli-${process.pid}.mjs`);
		writeFileSync(
			echoCli,
			[
				'const chunks = [];',
				'for await (const chunk of process.stdin) chunks.push(chunk);',
				'const stdin = Buffer.concat(chunks);',
				'process.stdout.write(JSON.stringify({ argv: process.argv.slice(2), stdinB64: stdin.toString("base64") }));'
			].join('\n'),
			'utf8'
		);
		try {
			const echoed = await runCliProcess(
				process.execPath,
				[echoCli, '--keep'],
				5_000,
				process.env,
				{
					stdin: prompt,
					cwd: tmpdir()
				}
			);
			const payload = JSON.parse(echoed.stdout) as { argv: string[]; stdinB64: string };
			expect(Buffer.from(payload.stdinB64, 'base64').equals(Buffer.from(prompt, 'utf8'))).toBe(
				true
			);
			expect(payload.argv).toEqual(['--keep']);
			expect(payload.argv.some((arg) => arg.includes('"hello"') || /[çãé]/.test(arg))).toBe(false);
		} finally {
			try {
				unlinkSync(echoCli);
			} catch {
				/* ignore */
			}
		}

		let capturedCommand: string | undefined;
		let capturedArgs: string[] | undefined;
		let capturedStdio: unknown;
		const spawnFn: SpawnFn = ((command, args, opts) => {
			capturedCommand = String(command);
			capturedArgs = (args ?? []).map(String);
			capturedStdio = opts?.stdio;
			return fakeChild({ echoStdin: true }) as ReturnType<SpawnFn>;
		}) as SpawnFn;
		const winEcho = await runCliProcess(
			'C:\\Users\\me\\.local\\bin\\agent.cmd',
			buildCliArgs('cursor-cli', 'auto'),
			1_000,
			{ ...process.env, ComSpec: 'C:\\Windows\\System32\\cmd.exe' },
			{ stdin: prompt, cwd: tmpdir(), spawnFn, platform: 'win32' }
		);
		expect(Buffer.from(winEcho.stdout, 'utf8').equals(Buffer.from(prompt, 'utf8'))).toBe(true);
		expect(capturedCommand?.toLowerCase()).toContain('cmd.exe');
		expect(capturedStdio).toEqual(['pipe', 'pipe', 'pipe']);
		expect(capturedArgs?.[0]).toBe('/d');
		expect(capturedArgs?.some((arg) => arg.includes('"hello"') || arg.includes(prompt))).toBe(
			false
		);
		expect(capturedArgs?.some((arg) => /[çãé]/.test(arg) || arg.includes('\\C:\\temp'))).toBe(
			false
		);

		for (const provider of ['cursor-cli', 'gemini-cli', 'claude-code'] as const) {
			const args = buildCliArgs(provider, 'auto');
			expect(args.join('\0')).not.toContain(prompt);
			expect(args.some((arg) => /["\\\nçãé]/.test(arg))).toBe(false);
		}
	});
});
