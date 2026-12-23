#!/usr/bin/env bun
/**
 * Local studio server for the Tauri shell / desktop packaging path.
 * Prefers production preview when `build/` exists; otherwise Vite dev.
 */
import { existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';

process.env.INTRO_DESKTOP ??= '1';
process.env.INTRO_DATABASE_URL ??= 'file:./data/intro.db';

const root = resolve(import.meta.dir, '..');
const hasBuild =
	existsSync(resolve(root, 'build')) || existsSync(resolve(root, '.svelte-kit/output'));

const args = hasBuild
	? ['run', 'preview', '--', '--host', '127.0.0.1', '--port', '4317', '--strictPort']
	: ['run', 'dev'];

const child = spawn('bun', args, {
	cwd: root,
	stdio: 'inherit',
	env: process.env
});

child.on('exit', (code, signal) => {
	if (signal) process.kill(process.pid, signal);
	process.exit(code ?? 1);
});
