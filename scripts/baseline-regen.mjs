#!/usr/bin/env bun
/**
 * Local maintainer helpers that mirror `.github/workflows/baseline-regen.yml`.
 * CI inlines guard / PNG filter / commit in the workflow YAML so those steps
 * never run from the target branch. Usage:
 *   bun ./scripts/baseline-regen.mjs guard <branch>
 *   bun ./scripts/baseline-regen.mjs commit <branch>
 */
import { spawnSync } from 'node:child_process';
import { assertRegenBranch, selectHarnessLinuxPngs } from '../src/lib/harness/baseline-regen.ts';

const [command, branchArg] = process.argv.slice(2);

function git(args, opts = {}) {
	const result = spawnSync('git', args, { encoding: 'utf8', ...opts });
	if (result.status !== 0) {
		throw new Error(result.stderr || result.stdout || `git ${args.join(' ')} failed`);
	}
	return (result.stdout ?? '').trim();
}

if (command === 'guard') {
	const name = assertRegenBranch(branchArg ?? '');
	process.stdout.write(`${name}\n`);
	process.exit(0);
}

if (command === 'commit') {
	const name = assertRegenBranch(branchArg ?? '');
	git(['add', '--', 'e2e/harness-visual.spec.ts-snapshots']);
	const staged = git(['diff', '--cached', '--name-only', '-z']).split('\0').filter(Boolean);
	const keep = new Set(selectHarnessLinuxPngs(staged));
	for (const path of staged) {
		if (!keep.has(path)) git(['reset', '-q', 'HEAD', '--', path]);
	}
	const remaining = git(['diff', '--cached', '--name-only', '-z']).split('\0').filter(Boolean);
	if (remaining.some((path) => !keep.has(path))) {
		throw new Error(
			`staged non-linux png: ${remaining.filter((path) => !keep.has(path)).join(', ')}`
		);
	}
	if (remaining.length === 0) {
		console.log('no *-linux.png changes');
		process.exit(0);
	}
	git([
		'-c',
		'user.name=github-actions[bot]',
		'-c',
		'user.email=41898282+github-actions[bot]@users.noreply.github.com',
		'commit',
		'-m',
		`test(ux): atualizar ${remaining.length} PNGs Linux do harness`
	]);
	git(['push', '-u', 'origin', `HEAD:refs/heads/${name}`]);
	console.log(`committed ${remaining.length} *-linux.png → ${name}`);
	process.exit(0);
}

throw new Error('usage: baseline-regen.mjs guard|commit <branch>');
