import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, isAbsolute, join } from 'node:path';

/** Quote a Windows cmd.exe argument (doubles embedded quotes). */
export function winQuoteArg(arg: string): string {
	if (arg.length === 0) return '""';
	if (!/[\s"]/u.test(arg)) return arg;
	return `"${arg.replace(/"/g, '""')}"`;
}

/** Extra dirs often holding Cursor / Bun CLIs but missing from IDE-spawned PATH. */
export function cliPathExtras(
	home: string = homedir(),
	env: NodeJS.ProcessEnv = process.env
): string[] {
	const extras = [
		join(home, '.local', 'bin'),
		join(home, '.cursor', 'bin'),
		join(home, '.bun', 'bin')
	];
	if (process.platform === 'win32') {
		const local = env.LOCALAPPDATA || join(home, 'AppData', 'Local');
		extras.push(
			join(local, 'cursor-agent'),
			join(local, 'Programs', 'cursor'),
			join(home, 'AppData', 'Local', 'cursor-agent')
		);
	}
	return extras;
}

/** Prepend known CLI install dirs onto PATH / Path for child processes. */
export function enrichCliEnv(env: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
	const existing = env.PATH || env.Path || '';
	const parts = [...cliPathExtras(homedir(), env), ...existing.split(delimiter)].filter(Boolean);
	const seen = new Set<string>();
	const path = parts
		.filter((p) => {
			const key = process.platform === 'win32' ? p.toLowerCase() : p;
			if (seen.has(key)) return false;
			seen.add(key);
			return true;
		})
		.join(delimiter);
	return { ...env, PATH: path, Path: path };
}

/**
 * Resolve a bare binary name to an absolute path using `where`/`which` and PATH walk.
 * Returns null if not found.
 */
export function resolveCliBinary(
	name: string,
	env: NodeJS.ProcessEnv = process.env
): string | null {
	const trimmed = name.trim();
	if (!trimmed) return null;
	if (isAbsolute(trimmed) || trimmed.includes('/') || trimmed.includes('\\')) {
		return existsSync(trimmed) ? trimmed : null;
	}

	const enriched = enrichCliEnv(env);

	if (process.platform === 'win32') {
		try {
			const out = execFileSync('where.exe', [trimmed], {
				env: enriched,
				encoding: 'utf8',
				windowsHide: true
			});
			const first = out
				.split(/\r?\n/)
				.map((line) => line.trim())
				.find((line) => line.length > 0);
			if (first && existsSync(first)) return first;
		} catch {
			/* fall through to PATH walk */
		}
		const exts = (enriched.PATHEXT || '.CMD;.EXE;.BAT;.COM')
			.split(';')
			.map((e) => e.trim())
			.filter(Boolean);
		for (const dir of (enriched.PATH || '').split(delimiter)) {
			if (!dir) continue;
			for (const ext of ['', ...exts]) {
				const candidate = join(dir, trimmed + ext);
				if (existsSync(candidate)) return candidate;
			}
		}
		return null;
	}

	try {
		const out = execFileSync('which', [trimmed], { env: enriched, encoding: 'utf8' });
		const first = out.trim().split(/\r?\n/)[0]?.trim();
		return first && existsSync(first) ? first : null;
	} catch {
		for (const dir of (enriched.PATH || '').split(delimiter)) {
			if (!dir) continue;
			const candidate = join(dir, trimmed);
			if (existsSync(candidate)) return candidate;
		}
		return null;
	}
}

export type SpawnCliTarget = {
	command: string;
	args: string[];
	shell: boolean;
	windowsVerbatimArguments?: boolean;
};

/**
 * Map a (possibly bare) binary + argv into a spawn target that works on Windows .cmd shims.
 */
export function buildSpawnTarget(
	binary: string,
	args: string[],
	env: NodeJS.ProcessEnv,
	platform: NodeJS.Platform = process.platform
): SpawnCliTarget {
	const enriched = enrichCliEnv(env);
	const resolved =
		isAbsolute(binary) || binary.includes('/') || binary.includes('\\')
			? binary
			: (resolveCliBinary(binary, enriched) ?? binary);

	if (platform === 'win32' && /\.(cmd|bat)$/i.test(resolved)) {
		const commandLine = [winQuoteArg(resolved), ...args.map(winQuoteArg)].join(' ');
		return {
			command: env.ComSpec || process.env.ComSpec || 'cmd.exe',
			args: ['/d', '/s', '/c', commandLine],
			shell: false,
			windowsVerbatimArguments: true
		};
	}

	return { command: resolved, args, shell: false };
}
