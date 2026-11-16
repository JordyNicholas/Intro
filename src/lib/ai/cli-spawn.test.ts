import { EventEmitter } from 'node:events';
import { existsSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { buildCliArgs, CLI_BINARY_FALLBACKS, CLI_DEFAULT_BINARIES } from './cli-invoke';
import { buildCliJsonPrompt, createCliProvider } from './cli-provider';
import { runCliProcess } from './cli-spawn';
import { extractJson } from './json-response';
import { buildPrompt } from './prompts';
import { isConnectionPingOk } from './test-connection';

type SpawnFn = typeof spawn;

function fakeChild(opts: {
	exitCode?: number | null;
	stdout?: string;
	stderr?: string;
	error?: NodeJS.ErrnoException;
	echoStdin?: boolean;
	onStdinEnd?: (data?: string | Buffer, encoding?: BufferEncoding) => void;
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
		opts.onStdinEnd?.(data, encoding);
		if (!opts.echoStdin) {
			if (opts.onStdinEnd) {
				queueMicrotask(() => child.emit('close', opts.exitCode ?? 0));
			}
			return;
		}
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
	if (opts.echoStdin || opts.onStdinEnd) return child;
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

/** Synthetic, PII-free prompts that cmd.exe used to mangle when they lived on argv. */
const EVAL_CONNECTION_TEST = buildPrompt('connection_test', {});
const EVAL_PING = buildCliJsonPrompt({
	messages: EVAL_CONNECTION_TEST.messages,
	schema: EVAL_CONNECTION_TEST.schema
});
const EVAL_LONG_PROMPT = `EVAL-LONG-${'x'.repeat(50 * 1024)}`;

const EVAL_PROMPTS: { name: string; prompt: string }[] = [
	{ name: 'nested double quotes', prompt: 'Responda "{\\"ok\\": true}"' },
	{ name: 'single quotes', prompt: "Reply with 'ok' and 'não'" },
	{
		name: 'backslashes and Windows path',
		prompt: 'Read C:\\work\\Intro then C:\\temp\\x\\file.txt'
	},
	{ name: 'LF newlines', prompt: 'line one\nline two\nação' },
	{ name: 'CRLF newlines', prompt: 'line one\r\nline two\r\ncoração' },
	{ name: 'Portuguese accents and cedilla', prompt: 'ação, coração, você — fill {"ok":true}' },
	{ name: 'emoji', prompt: 'Reply 👍 with {"ok":true} 🎯' },
	{ name: 'cmd metacharacters', prompt: 'keep & | < > ^ % intact in C:\\work\\Intro' },
	{ name: 'long ~50KB', prompt: EVAL_LONG_PROMPT },
	{ name: 'empty', prompt: '' },
	{ name: 'whitespace-only', prompt: ' \t ' },
	{ name: 'connection_test ping prompt', prompt: EVAL_PING }
];

type EvalTarget = {
	label: string;
	provider: string;
	binary: string;
	model?: string;
	platform: NodeJS.Platform;
};

function evalLinuxTargets(): EvalTarget[] {
	return Object.entries(CLI_DEFAULT_BINARIES).flatMap(([provider, binary]) => {
		const names = [binary, ...(CLI_BINARY_FALLBACKS[provider] ?? [])];
		return names.map((name) => ({
			label: `${provider} ${name} linux`,
			provider,
			binary: `/usr/bin/${name}`,
			model: provider === 'gemini-cli' ? 'gemini-2.5-flash' : 'auto',
			platform: 'linux' as const
		}));
	});
}

function evalWin32Targets(): EvalTarget[] {
	return Object.entries(CLI_DEFAULT_BINARIES).flatMap(([provider, binary]) => {
		const names = [binary, ...(CLI_BINARY_FALLBACKS[provider] ?? [])];
		return names.map((name) => ({
			label: `${provider} ${name}.cmd win32`,
			provider,
			binary: `C:\\Users\\user\\.local\\bin\\${name}.cmd`,
			model: provider === 'claude-code' ? 'sonnet' : 'auto',
			platform: 'win32' as const
		}));
	});
}

type CapturedSpawn = {
	command: string;
	args: string[];
	stdio: unknown;
	shell: boolean | string | undefined;
	stdinBytes: Buffer;
	stdinEncoding: BufferEncoding | undefined;
	stdinEndCalls: number;
};

function stdinBytesFromEnd(data?: string | Buffer, encoding?: BufferEncoding): Buffer {
	if (data == null) return Buffer.alloc(0);
	if (typeof data === 'string') return Buffer.from(data, encoding ?? 'utf8');
	return Buffer.from(data);
}

function expectPromptOffArgv(args: string[], prompt: string): void {
	for (const arg of args) {
		if (prompt.length > 0) {
			expect(arg).not.toBe(prompt);
			expect(arg.includes(prompt)).toBe(false);
		}
		if (prompt.length >= 24) {
			expect(arg.includes(prompt.slice(0, 24))).toBe(false);
		}
		if (prompt.length >= 64) {
			expect(arg.includes(prompt.slice(16, 48))).toBe(false);
		}
	}
}

async function spawnPrompt(target: EvalTarget, prompt: string): Promise<CapturedSpawn> {
	const captured: {
		command?: string;
		args: string[];
		stdio?: unknown;
		shell?: boolean | string;
		chunks: Buffer[];
		stdinEncoding?: BufferEncoding;
		stdinEndCalls: number;
	} = { args: [], chunks: [], stdinEndCalls: 0 };

	const spawnFn: SpawnFn = ((command, args, opts) => {
		captured.command = String(command);
		captured.args = (args ?? []).map(String);
		captured.stdio = opts?.stdio;
		captured.shell = opts?.shell;
		return fakeChild({
			onStdinEnd: (data, encoding) => {
				captured.stdinEndCalls += 1;
				captured.stdinEncoding = encoding;
				captured.chunks.push(stdinBytesFromEnd(data, encoding));
			}
		}) as ReturnType<SpawnFn>;
	}) as SpawnFn;

	const env =
		target.platform === 'win32'
			? { ...process.env, ComSpec: 'C:\\Windows\\System32\\cmd.exe' }
			: process.env;

	await runCliProcess(target.binary, buildCliArgs(target.provider, target.model), 1_000, env, {
		stdin: prompt,
		cwd: tmpdir(),
		spawnFn,
		platform: target.platform
	});

	return {
		command: captured.command ?? '',
		args: captured.args,
		stdio: captured.stdio,
		shell: captured.shell,
		stdinBytes: Buffer.concat(captured.chunks),
		stdinEncoding: captured.stdinEncoding,
		stdinEndCalls: captured.stdinEndCalls
	};
}

const PING_INPUT = {
	messages: EVAL_CONNECTION_TEST.messages,
	schema: EVAL_CONNECTION_TEST.schema
};

describe('CLI prompt stdin regression (eval)', () => {
	it('never puts the full prompt (or a large substring) on argv for each CLI provider/binary', async () => {
		const prompt = EVAL_PROMPTS.find((row) => row.name === 'nested double quotes')!.prompt;
		const targets = [...evalLinuxTargets(), ...evalWin32Targets()];
		expect(targets.length).toBeGreaterThanOrEqual(6);

		for (const target of targets) {
			const builtArgs = buildCliArgs(target.provider, target.model);
			expectPromptOffArgv(builtArgs, prompt);

			const captured = await spawnPrompt(target, prompt);
			expectPromptOffArgv(captured.args, prompt);
			expect(captured.stdio).toEqual(['pipe', 'pipe', 'pipe']);
			expect(captured.shell).toBe(false);

			if (target.platform === 'win32') {
				expect(captured.command.toLowerCase()).toContain('cmd.exe');
				expect(captured.args[0]).toBe('/d');
				expect(captured.args[2]).toBe('/c');
			} else {
				expect(captured.command).toBe(target.binary);
				expect(captured.args).toEqual(builtArgs);
			}
		}
	});

	it.each(EVAL_PROMPTS)(
		'writes $name to stdin byte-exact (UTF-8 Buffer) and ends stdin',
		async ({ prompt }) => {
			const target = evalLinuxTargets()[0]!;
			const captured = await spawnPrompt(target, prompt);
			expect(captured.stdinBytes.equals(Buffer.from(prompt, 'utf8'))).toBe(true);
			expect(captured.stdinEncoding).toBe('utf8');
			expect(captured.stdinEndCalls).toBe(1);
			expectPromptOffArgv(captured.args, prompt);
		}
	);

	it('closes stdin after writing so the CLI cannot hang waiting for EOF', async () => {
		const prompt = 'Responda "{\\"ok\\": true}"';
		for (const target of [...evalLinuxTargets(), ...evalWin32Targets()]) {
			const captured = await spawnPrompt(target, prompt);
			expect(captured.stdinEndCalls).toBe(1);
			expect(captured.stdinBytes.equals(Buffer.from(prompt, 'utf8'))).toBe(true);
		}
	});

	it('writes identical stdin bytes on simulated win32 and linux', async () => {
		const linuxByProvider = new Map(evalLinuxTargets().map((t) => [t.provider, t]));
		const win32ByProvider = new Map(evalWin32Targets().map((t) => [t.provider, t]));
		expect(linuxByProvider.size).toBe(win32ByProvider.size);

		for (const { name, prompt } of EVAL_PROMPTS) {
			for (const provider of linuxByProvider.keys()) {
				const linux = await spawnPrompt(linuxByProvider.get(provider)!, prompt);
				const win32 = await spawnPrompt(win32ByProvider.get(provider)!, prompt);
				const expected = Buffer.from(prompt, 'utf8');
				expect(linux.stdinBytes.equals(expected), `${name} ${provider} linux`).toBe(true);
				expect(win32.stdinBytes.equals(expected), `${name} ${provider} win32`).toBe(true);
				expect(linux.stdinBytes.equals(win32.stdinBytes), `${name} ${provider} platforms`).toBe(
					true
				);
				expect(linux.stdinEndCalls).toBe(1);
				expect(win32.stdinEndCalls).toBe(1);
			}
		}
	});

	it('accepts exact ping JSON and does not treat mangled {ok:true} as success', async () => {
		const exact = '{"ok":true}';
		expect(extractJson(exact)).toEqual({ ok: true });
		expect(isConnectionPingOk(extractJson(exact))).toBe(true);

		expect(() => extractJson('{ok:true}')).toThrow(/not valid JSON/);
		expect(() => extractJson("{'ok':true}")).toThrow(/not valid JSON/);

		const passing = createCliProvider({
			id: 'gemini-cli',
			invoke: async () => exact
		});
		await expect(passing.completeJson(PING_INPUT)).resolves.toEqual({ ok: true });

		const mangled = createCliProvider({
			id: 'cursor-cli',
			allowExternal: true,
			invoke: async () => '{ok:true}'
		});
		await expect(mangled.completeJson(PING_INPUT)).rejects.toMatchObject({
			code: 'schema_invalid',
			rawText: '{ok:true}'
		});
	});
});
