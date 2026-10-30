import { describe, expect, it } from 'vitest';
import {
	aggregateCliFailures,
	cliFailureFromExit,
	cliFailureFromSpawnError,
	looksLikeWorkspaceTrust,
	maskCliDetail,
	stripCliTracing
} from './cli-error';

const TRUST_OUTPUT = [
	'⚠ Workspace Trust Required',
	'Do you trust the contents of this directory? C:\\Users\\jordy\\source\\Intro',
	'binary: C:\\Users\\jordy\\AppData\\Local\\cursor-agent\\agent.cmd',
	'cursor-retrieval: tracing to C:\\Users\\jordy\\AppData\\Local\\Temp\\cursor-log.txt'
].join('\n');

describe('looksLikeWorkspaceTrust', () => {
	it('detects the Cursor trust prompt', () => {
		expect(looksLikeWorkspaceTrust(TRUST_OUTPUT)).toBe(true);
		expect(looksLikeWorkspaceTrust('spawn agent ENOENT')).toBe(false);
	});
});

describe('stripCliTracing', () => {
	it('drops cursor-retrieval tracing lines', () => {
		expect(stripCliTracing(TRUST_OUTPUT)).not.toMatch(/cursor-retrieval/i);
		expect(stripCliTracing(TRUST_OUTPUT)).toContain('Workspace Trust Required');
	});
});

describe('maskCliDetail', () => {
	it('redacts Windows user and repo paths', () => {
		const detail = maskCliDetail(TRUST_OUTPUT, {
			repoRoot: 'C:\\Users\\jordy\\source\\Intro'
		});
		expect(detail).toContain('C:\\Users\\<user>\\AppData\\Local\\cursor-agent\\agent.cmd');
		expect(detail).not.toContain('jordy');
		expect(detail).toContain('<repo>');
		expect(detail).not.toMatch(/source\\Intro/i);
		expect(detail).not.toMatch(/cursor-retrieval/i);
	});

	it('redacts Linux home and repo paths', () => {
		const raw = [
			'CLI failed in /home/alice/work/Intro/src/lib/ai/cli-spawn.ts',
			'cursor-retrieval: tracing to /tmp/cursor-retrieval.log'
		].join('\n');
		const detail = maskCliDetail(raw, { repoRoot: '/home/alice/work/Intro' });
		expect(detail).toContain('<repo>/src/lib/ai/cli-spawn.ts');
		expect(detail).not.toContain('/home/alice');
		expect(detail).not.toMatch(/cursor-retrieval/i);
	});
});

describe('cliFailureFromSpawnError', () => {
	it('labels only ENOENT as CLI not found', () => {
		const missing = cliFailureFromSpawnError(
			Object.assign(new Error('spawn agent ENOENT'), { code: 'ENOENT' }),
			'agent'
		);
		expect(missing.code).toBe('unreachable');
		expect(missing.errno).toBe('ENOENT');
		expect(missing.summary.en).toMatch(/not found/i);
		expect(missing.summary.pt).toMatch(/não encontrado/i);
		expect(missing.message).toBe(missing.summary.en);

		const other = cliFailureFromSpawnError(
			Object.assign(new Error('EACCES'), { code: 'EACCES' }),
			'agent'
		);
		expect(other.code).toBe('unreachable');
		expect(other.summary.en).not.toMatch(/not found/i);
		expect(other.summary.en).toMatch(/started but failed|failed to start/i);
	});
});

describe('cliFailureFromExit', () => {
	it('returns cli_workspace_trust with a clear action', () => {
		const failure = cliFailureFromExit({
			binary: 'agent',
			exitCode: 1,
			stdout: '',
			stderr: TRUST_OUTPUT
		});
		expect(failure.code).toBe('cli_workspace_trust');
		expect(failure.summary.en).toMatch(/workspace trust/i);
		expect(failure.summary.en).toMatch(/--trust|terminal/i);
		expect(failure.summary.pt).toMatch(/confiança/i);
		expect(failure.detail).not.toMatch(/cursor-retrieval/i);
		expect(failure.message).toBe(failure.summary.en);
	});

	it('keeps a generic started-but-failed code for other non-zero exits', () => {
		const failure = cliFailureFromExit({
			binary: 'agent',
			exitCode: 1,
			stdout: '',
			stderr: 'Authentication required'
		});
		expect(failure.code).toBe('unreachable');
		expect(failure.summary.en).not.toMatch(/not found/i);
		expect(failure.detail).toContain('Authentication required');
	});
});

describe('aggregateCliFailures', () => {
	it('prefers workspace trust over a later PATH miss', () => {
		const trust = cliFailureFromExit({
			binary: 'agent',
			exitCode: 1,
			stdout: TRUST_OUTPUT,
			stderr: ''
		});
		const missing = cliFailureFromSpawnError(
			Object.assign(new Error('spawn cursor-agent ENOENT'), { code: 'ENOENT' }),
			'cursor-agent'
		);
		const aggregated = aggregateCliFailures(['agent', 'cursor-agent'], [trust, missing]);
		expect(aggregated.code).toBe('cli_workspace_trust');
	});

	it('uses the not-found copy only when every candidate was ENOENT', () => {
		const a = cliFailureFromSpawnError(
			Object.assign(new Error('spawn agent ENOENT'), { code: 'ENOENT' }),
			'agent'
		);
		const b = cliFailureFromSpawnError(
			Object.assign(new Error('spawn cursor-agent ENOENT'), { code: 'ENOENT' }),
			'cursor-agent'
		);
		const aggregated = aggregateCliFailures(['agent', 'cursor-agent'], [a, b]);
		expect(aggregated.summary.en).toMatch(/not found/i);
		expect(aggregated.code).toBe('unreachable');
	});
});
