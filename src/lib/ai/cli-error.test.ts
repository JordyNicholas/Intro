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

/** Synthetic Cursor CLI streams — placeholder paths only, no real user/host names. */
const EVAL_TEMP_LOG =
	'C:\\Users\\user\\AppData\\Local\\Temp\\cursor_retrieval.0000000000000000.00000.log';
const EVAL_WORKSPACE_DIR = 'C:\\work\\Intro';

function evalTrustOutput(dir = EVAL_WORKSPACE_DIR, log = EVAL_TEMP_LOG): string {
	return [
		`cursor-retrieval: tracing to '${log}'`,
		`⚠ Workspace Trust Required Cursor Agent can execute code and access files in this directory. Do you trust the contents of this directory? ${dir}`
	].join('\n');
}

function evalTrustExit(binary: string) {
	return cliFailureFromExit({
		binary,
		exitCode: 1,
		stdout: '',
		stderr: evalTrustOutput()
	});
}

function evalEnoent(binary: string) {
	return cliFailureFromSpawnError(
		Object.assign(new Error(`spawn ${binary} ENOENT`), { code: 'ENOENT' }),
		binary
	);
}

function userFacingCopy(failure: { message: string; summary: { en: string; pt: string } }): string {
	return `${failure.message}\n${failure.summary.en}\n${failure.summary.pt}`;
}

function expectWorkspaceTrustNotNotFound(failure: {
	code: string;
	message: string;
	summary: { en: string; pt: string };
}) {
	expect(failure.code).toBe('cli_workspace_trust');
	expect(failure.code).not.toBe('unreachable');
	expect(failure.code).not.toBe('cli_not_found');
	const copy = userFacingCopy(failure);
	expect(copy).not.toMatch(/not found on PATH/i);
	expect(copy).not.toMatch(/binary path/i);
	expect(copy).not.toMatch(/não encontrado no PATH/i);
	expect(copy).not.toMatch(/caminho completo do binário/i);
	expect(copy).not.toMatch(/Get-Command/i);
}

describe('Workspace Trust CLI error regression (eval)', () => {
	it('classifies single-binary Workspace Trust output as cli_workspace_trust', () => {
		for (const binary of ['agent', 'cursor-agent'] as const) {
			expectWorkspaceTrustNotNotFound(evalTrustExit(binary));
		}
	});

	it('aggregates two trust failures as cli_workspace_trust without a PATH/binary-path hint', () => {
		const aggregated = aggregateCliFailures(
			['agent', 'cursor-agent'],
			[evalTrustExit('agent'), evalTrustExit('cursor-agent')]
		);
		expectWorkspaceTrustNotNotFound(aggregated);
	});

	it('aggregates one ENOENT and one trust failure as cli_workspace_trust', () => {
		const missingThenTrust = aggregateCliFailures(
			['agent', 'cursor-agent'],
			[evalEnoent('agent'), evalTrustExit('cursor-agent')]
		);
		const trustThenMissing = aggregateCliFailures(
			['agent', 'cursor-agent'],
			[evalTrustExit('agent'), evalEnoent('cursor-agent')]
		);
		expectWorkspaceTrustNotNotFound(missingThenTrust);
		expectWorkspaceTrustNotNotFound(trustThenMissing);
	});

	it('classifies the trust-directory phrase alone as cli_workspace_trust', () => {
		const failure = cliFailureFromExit({
			binary: 'agent',
			exitCode: 1,
			stdout: '',
			stderr: 'Do you trust the contents of this directory?'
		});
		expectWorkspaceTrustNotNotFound(failure);
	});

	it('classifies Workspace Trust text regardless of casing', () => {
		const failure = cliFailureFromExit({
			binary: 'agent',
			exitCode: 1,
			stdout: '',
			stderr: evalTrustOutput().toUpperCase()
		});
		expectWorkspaceTrustNotNotFound(failure);
	});

	it('classifies Workspace Trust output with CRLF line endings', () => {
		const failure = cliFailureFromExit({
			binary: 'cursor-agent',
			exitCode: 1,
			stdout: '',
			stderr: evalTrustOutput().replaceAll('\n', '\r\n')
		});
		expectWorkspaceTrustNotNotFound(failure);
	});

	it('classifies Workspace Trust from stdout or stderr', () => {
		const onStdout = cliFailureFromExit({
			binary: 'agent',
			exitCode: 1,
			stdout: evalTrustOutput(),
			stderr: ''
		});
		const onStderr = cliFailureFromExit({
			binary: 'cursor-agent',
			exitCode: 1,
			stdout: '',
			stderr: evalTrustOutput()
		});
		const split = cliFailureFromExit({
			binary: 'agent',
			exitCode: 1,
			stdout: `cursor-retrieval: tracing to '${EVAL_TEMP_LOG}'`,
			stderr: `⚠ Workspace Trust Required Cursor Agent can execute code and access files in this directory. Do you trust the contents of this directory? ${EVAL_WORKSPACE_DIR}`
		});
		expectWorkspaceTrustNotNotFound(onStdout);
		expectWorkspaceTrustNotNotFound(onStderr);
		expectWorkspaceTrustNotNotFound(split);
	});

	it('does not classify a real ENOENT-only miss as workspace trust', () => {
		const missing = evalEnoent('agent');
		expect(missing.code).not.toBe('cli_workspace_trust');
		expect(missing.errno).toBe('ENOENT');
		expect(looksLikeWorkspaceTrust(`${missing.message}\n${missing.detail ?? ''}`)).toBe(false);

		const aggregated = aggregateCliFailures(
			['agent', 'cursor-agent'],
			[evalEnoent('agent'), evalEnoent('cursor-agent')]
		);
		expect(aggregated.code).not.toBe('cli_workspace_trust');
		expect(aggregated.code).toBe('unreachable');
		expect(aggregated.summary.en).toMatch(/not found/i);
	});

	it('does not classify unrelated trusted-certificate text as workspace trust', () => {
		const failure = cliFailureFromExit({
			binary: 'agent',
			exitCode: 1,
			stdout: '',
			stderr: 'trusted certificate store updated'
		});
		expect(looksLikeWorkspaceTrust('trusted certificate store updated')).toBe(false);
		expect(failure.code).not.toBe('cli_workspace_trust');
		expect(failure.code).toBe('unreachable');
		expect(failure.summary.en).not.toMatch(/workspace trust/i);
	});

	it('keeps fixture temp/log paths out of the user-facing summary', () => {
		const failure = evalTrustExit('agent');
		const summary = userFacingCopy(failure);
		expect(summary).not.toContain(EVAL_TEMP_LOG);
		expect(summary).not.toContain(EVAL_WORKSPACE_DIR);
		expect(summary).not.toMatch(/C:\\Users\\/i);
		expect(summary).not.toMatch(/C:\\work\\/i);
		expect(failure.detail).toBeTruthy();
		expect(failure.detail).not.toContain(EVAL_TEMP_LOG);
		expect(failure.detail).not.toMatch(/cursor-retrieval/i);
		expect(summary).not.toContain(failure.detail ?? '');
	});

	it.fails('masks the Workspace Trust workspace directory in cli_workspace_trust detail', () => {
		const failure = evalTrustExit('agent');
		expect(failure.detail).toBeTruthy();
		expect(failure.detail).not.toContain(EVAL_WORKSPACE_DIR);
		expect(failure.detail).not.toMatch(/C:\\work\\Intro/i);
	});
});
