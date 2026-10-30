#!/usr/bin/env bun
/**
 * Cross-platform desktop env for Vite/Tauri. Unix `FOO=bar cmd` is not valid in
 * Windows cmd.exe; this sets the same variables then spawns bun.
 *
 *   bun ./scripts/desktop-env.mjs          # INTRO_DESKTOP + sqlite URL → bun run dev
 *   bun ./scripts/desktop-env.mjs build    # INTRO_DESKTOP_BUILD + INTRO_DESKTOP → vite build
 */
import { spawn } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** @typedef {'dev' | 'build'} DesktopMode */

export const DESKTOP_DEV_ENV = {
	INTRO_DESKTOP: '1',
	INTRO_DATABASE_URL: 'file:./data/intro.db'
};

export const DESKTOP_BUILD_ENV = {
	INTRO_DESKTOP_BUILD: '1',
	INTRO_DESKTOP: '1'
};

/** Inline `KEY=val cmd` that cmd.exe cannot parse. */
export const UNIX_ENV_PREFIX_RE = /(?:^|[\s"'])[A-Za-z_][A-Za-z0-9_]*=\S+\s+\S/;

/**
 * @param {string[]} argv
 * @returns {DesktopMode}
 */
export function desktopModeFromArgs(argv) {
	const args = argv.filter((item) => item !== '--print-env');
	if (args[0] === 'build') return 'build';
	if (args[0] === 'dev' || args[0] === undefined) return 'dev';
	throw new Error('usage: desktop-env.mjs [dev|build] [--print-env]');
}

/**
 * @param {DesktopMode} mode
 * @returns {Record<string, string>}
 */
export function desktopEnvFor(mode) {
	return mode === 'build' ? { ...DESKTOP_BUILD_ENV } : { ...DESKTOP_DEV_ENV };
}

/**
 * @param {DesktopMode} mode
 * @param {NodeJS.ProcessEnv} [env]
 */
export function applyDesktopEnv(mode, env = process.env) {
	Object.assign(env, desktopEnvFor(mode));
	return env;
}

if (import.meta.main) {
	let mode;
	try {
		mode = desktopModeFromArgs(process.argv.slice(2));
	} catch (error) {
		console.error(error instanceof Error ? error.message : error);
		process.exit(2);
	}

	applyDesktopEnv(mode);

	if (process.argv.includes('--print-env')) {
		const assigned = desktopEnvFor(mode);
		console.log(
			JSON.stringify(
				Object.fromEntries(Object.keys(assigned).map((key) => [key, process.env[key]]))
			)
		);
		process.exit(0);
	}

	const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
	const args = mode === 'build' ? ['run', 'build'] : ['run', 'dev'];
	const child = spawn('bun', args, {
		cwd: root,
		stdio: 'inherit',
		env: process.env
	});
	child.on('exit', (code, signal) => {
		if (signal) process.kill(process.pid, signal);
		process.exit(code ?? 1);
	});
}
