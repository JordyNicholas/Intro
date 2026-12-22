import { EventEmitter } from 'node:events';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
	DESKTOP_BUILD_ENV,
	DESKTOP_DEV_ENV,
	UNIX_ENV_PREFIX_RE,
	attachDesktopChild,
	bunExecutable,
	desktopEnvFor,
	desktopModeFromArgs,
	desktopSpawnArgs,
	spawnDesktopChild
} from '../../../scripts/desktop-env.mjs';

const root = resolve(import.meta.dirname, '../../..');
const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8')) as {
	scripts: Record<string, string>;
};
type LinuxDebBundle = { linux: { deb: { depends: string[] } } };
const tauri = JSON.parse(readFileSync(resolve(root, 'src-tauri/tauri.conf.json'), 'utf8')) as {
	build: { beforeDevCommand: string; beforeBuildCommand: string };
	bundle: LinuxDebBundle;
};

describe('desktop-env', () => {
	it('declares Bun bootstrap tools only for the slim Ubuntu DEB and D-Bus for both', () => {
		const embedded = JSON.parse(
			readFileSync(resolve(root, 'src-tauri/tauri.embedded.json'), 'utf8')
		) as { bundle: LinuxDebBundle & { externalBin: string[] } };
		expect(tauri.bundle.linux.deb.depends).toEqual(['curl', 'unzip', 'libdbus-1-3']);
		expect(embedded.bundle.externalBin).toContain('binaries/intro-bun');
		expect(embedded.bundle.linux.deb.depends).toEqual(['libdbus-1-3']);
	});

	it('maps dev and build to the same flags the Unix prefixes used', () => {
		expect(desktopModeFromArgs([])).toBe('dev');
		expect(desktopModeFromArgs(['dev'])).toBe('dev');
		expect(desktopModeFromArgs(['build', '--print-env'])).toBe('build');
		expect(desktopEnvFor('dev')).toEqual(DESKTOP_DEV_ENV);
		expect(desktopEnvFor('build')).toEqual(DESKTOP_BUILD_ENV);
		expect(DESKTOP_DEV_ENV).toEqual({
			INTRO_DESKTOP: '1',
			INTRO_DATABASE_URL: 'file:./data/intro.db'
		});
		expect(DESKTOP_BUILD_ENV).toEqual({
			INTRO_DESKTOP_BUILD: '1',
			INTRO_DESKTOP: '1'
		});
	});

	it('prints those flags from the CLI without spawning Vite', () => {
		const script = resolve(root, 'scripts/desktop-env.mjs');
		const dev = spawnSync('bun', [script, '--print-env'], { encoding: 'utf8' });
		expect(dev.status).toBe(0);
		expect(JSON.parse(dev.stdout)).toEqual(DESKTOP_DEV_ENV);
		const build = spawnSync('bun', [script, 'build', '--print-env'], { encoding: 'utf8' });
		expect(build.status).toBe(0);
		expect(JSON.parse(build.stdout)).toEqual(DESKTOP_BUILD_ENV);
	});

	it('does not use Unix KEY=val prefixes in package.json or Tauri before* commands', () => {
		const related = ['desktop:dev', 'build:desktop', 'tauri:dev', 'tauri:build', 'tauri'];
		for (const name of related) {
			const script = pkg.scripts[name];
			expect(script, name).toBeTruthy();
			expect(script, name).not.toMatch(UNIX_ENV_PREFIX_RE);
		}
		for (const name of Object.keys(pkg.scripts)) {
			expect(pkg.scripts[name], name).not.toMatch(UNIX_ENV_PREFIX_RE);
		}
		expect(tauri.build.beforeDevCommand).toBe('bun run desktop:dev');
		expect(tauri.build.beforeDevCommand).not.toMatch(UNIX_ENV_PREFIX_RE);
		expect(tauri.build.beforeBuildCommand).not.toMatch(UNIX_ENV_PREFIX_RE);
		expect(pkg.scripts['desktop:dev']).toBe('bun ./scripts/desktop-env.mjs');
		expect(pkg.scripts['build:desktop']).toBe('bun ./scripts/desktop-env.mjs build');
	});

	it('spawns process.execPath instead of the bun command name', () => {
		expect(bunExecutable()).toBe(process.execPath);
		expect(desktopSpawnArgs('dev')).toEqual(['run', 'dev']);
		expect(desktopSpawnArgs('build')).toEqual(['run', 'build']);

		const captured: { file?: string; args?: readonly string[] } = {};
		const child = new EventEmitter();
		spawnDesktopChild('dev', {
			spawnFn: ((file: string, args: readonly string[]) => {
				captured.file = file;
				captured.args = args;
				return child;
			}) as typeof spawn
		});
		expect(captured.file).toBe(process.execPath);
		expect(captured.args).toEqual(['run', 'dev']);
	});

	it('forwards SIGINT and SIGTERM to the child and surfaces spawn errors', () => {
		const child = Object.assign(new EventEmitter(), {
			killed: false,
			kill: vi.fn()
		});
		const proc = Object.assign(new EventEmitter(), {
			exit: vi.fn()
		});
		attachDesktopChild(child as unknown as ChildProcess, {
			proc: proc as unknown as NodeJS.Process
		});
		proc.emit('SIGINT');
		expect(child.kill).toHaveBeenCalledWith('SIGINT');
		proc.emit('SIGTERM');
		expect(child.kill).toHaveBeenCalledWith('SIGTERM');

		child.emit('error', new Error('spawn bun ENOENT'));
		expect(proc.exit).toHaveBeenCalledWith(1);

		child.emit('exit', 0, null);
		expect(proc.exit).toHaveBeenCalledWith(0);
	});
});
