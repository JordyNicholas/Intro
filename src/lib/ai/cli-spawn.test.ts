import { EventEmitter } from 'node:events';
import { spawn } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { runCliProcess } from './cli-spawn';

type SpawnFn = typeof spawn;

function fakeChild(opts: {
	exitCode?: number | null;
	stdout?: string;
	stderr?: string;
	error?: NodeJS.ErrnoException;
}) {
	const child = new EventEmitter() as EventEmitter & {
		stdout: EventEmitter;
		stderr: EventEmitter;
		kill: () => void;
	};
	child.stdout = new EventEmitter();
	child.stderr = new EventEmitter();
	child.kill = () => undefined;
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
});
