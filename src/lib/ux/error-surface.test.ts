import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { studioCopy } from './studio-copy';
import {
	ERROR_SURFACE_CODES,
	connectionErrorSurface,
	formatErrorDetails,
	resolveErrorSurfaceCode
} from './error-surface';

const root = resolve(import.meta.dirname, '../../..');

function read(path: string): string {
	return readFileSync(resolve(root, path), 'utf8');
}

const HOME_PATH = '/home/jane/.local/share/cursor/agent/bin/agent-linux-x64';
const WIN_PATH = 'C:\\Users\\jane\\AppData\\Local\\agent.exe';
const DETAIL_PATH = '/opt/cursor/agent/bin/agent-linux-x64';

describe('error surface mapper', () => {
	it('maps known codes to a short EN title, summary, and 1–3 steps', () => {
		const en = studioCopy('en');
		expect(en.setup.couldNotConnect).toBe('Couldn’t connect');
		for (const code of ERROR_SURFACE_CODES) {
			const surface = connectionErrorSurface(
				{ code, message: `raw ${code}`, detail: DETAIL_PATH },
				'en'
			);
			expect(surface.title).toBe('Couldn’t connect');
			expect(surface.summary).toBe(en.errorSurface.summaries[code]);
			expect(surface.summary.includes('\n')).toBe(false);
			expect(surface.steps.length).toBeGreaterThanOrEqual(1);
			expect(surface.steps.length).toBeLessThanOrEqual(3);
			expect(surface.details).toContain(`Code: ${code}`);
			expect(surface.details).toContain(DETAIL_PATH);
		}
	});

	it('maps the same codes to PT title, summary, and steps', () => {
		const pt = studioCopy('pt');
		expect(pt.setup.couldNotConnect).toBe('Não foi possível conectar');
		const surface = connectionErrorSurface(
			{ code: 'unauthorized', message: 'API key is required.' },
			'pt'
		);
		expect(surface.title).toBe('Não foi possível conectar');
		expect(surface.summary).toBe('O provedor recusou a chave.');
		expect(surface.steps).toEqual(pt.errorSurface.steps.unauthorized);
		expect(surface.steps).toContain('Cole a chave de API de novo.');
	});

	it('uses Eng summary[lang] on the card and keeps PATH-shaped message out of details', () => {
		const summary = {
			en: 'CLI not found on PATH. Paste the full binary path into the wizard.',
			pt: 'CLI não encontrado no PATH. Cole o caminho completo do binário no assistente.'
		};
		const pt = connectionErrorSurface(
			{
				code: 'unreachable',
				message: `spawn ${HOME_PATH} ENOENT (${WIN_PATH})`,
				summary,
				detail: 'CLI not found on PATH (agent)'
			},
			'pt'
		);
		expect(pt.summary).toBe(summary.pt);
		expect(pt.details).toContain('CLI not found on PATH (agent)');
		expect(pt.details).not.toContain(HOME_PATH);
		expect(pt.details).not.toContain('/home/jane');
		expect(pt.details).not.toContain(WIN_PATH);
		expect(pt.details).not.toContain('C:\\Users\\jane');

		const en = connectionErrorSurface(
			{
				code: 'unreachable',
				message: `spawn ${HOME_PATH} ENOENT (${WIN_PATH})`,
				summary,
				detail: 'CLI not found on PATH (agent)'
			},
			'en'
		);
		expect(en.summary).toBe(summary.en);
		expect(en.details).not.toContain('/home/jane');
		expect(en.details).not.toContain('C:\\Users\\jane');
	});

	it('does not treat workspace_trust as a server error-surface code', () => {
		expect(ERROR_SURFACE_CODES).not.toContain('workspace_trust');
		expect(ERROR_SURFACE_CODES).toContain('cli_workspace_trust');
		expect(resolveErrorSurfaceCode('workspace_trust')).toBe('unknown');
		expect(read('src/lib/ux/error-surface.ts')).not.toMatch(/^\s*'workspace_trust',/m);
	});

	it('maps only cli_workspace_trust (and trust phrasing) to the trust hint', () => {
		expect(resolveErrorSurfaceCode('cli_workspace_trust')).toBe('cli_workspace_trust');
		expect(resolveErrorSurfaceCode('workspace_trust_required')).toBe('unknown');
		expect(resolveErrorSurfaceCode('workspace-trust-required')).toBe('unknown');
		expect(resolveErrorSurfaceCode('unreachable', 'Workspace Trust Required')).toBe(
			'cli_workspace_trust'
		);
		expect(
			resolveErrorSurfaceCode('unreachable', 'Do you trust the contents of this directory?')
		).toBe('cli_workspace_trust');
		const fromCode = connectionErrorSurface(
			{ code: 'cli_workspace_trust', message: 'Cursor CLI needs workspace trust.' },
			'en'
		);
		expect(fromCode.summary).toBe('Cursor CLI needs workspace trust.');
		expect(fromCode.steps[0]).toContain('--trust');
		const fromMessage = connectionErrorSurface(
			{
				code: 'unreachable',
				message: 'Cursor Agent: Workspace Trust Required for /home/jane/project'
			},
			'pt'
		);
		expect(fromMessage.code).toBe('cli_workspace_trust');
		expect(fromMessage.summary).toBe('O Cursor CLI pede confiança na pasta.');
		expect(fromMessage.steps[0]).toContain('--trust');
	});

	it('keeps schema_invalid ping copy even when Eng attached a generic CLI summary', () => {
		const surface = connectionErrorSurface(
			{
				code: 'schema_invalid',
				message: 'The CLI started but failed. Check the provider response below.',
				summary: {
					en: 'The CLI started but failed. Check the provider response below.',
					pt: 'O CLI iniciou, mas falhou. Veja a resposta do provedor abaixo.'
				},
				detail: 'sure, here is some prose'
			},
			'en'
		);
		expect(surface.summary).toBe('The response was not strict JSON.');
		expect(surface.details).toContain('Received: sure, here is some prose');
		expect(surface.details).not.toContain('The CLI started but failed');
	});

	it('explains schema_invalid as not strict JSON and shows expected ping next to received detail', () => {
		const received = 'sure, here is some prose\nnot json';
		const en = connectionErrorSurface(
			{
				code: 'schema_invalid',
				message: `Model response was not valid JSON. ${HOME_PATH}`,
				detail: received
			},
			'en'
		);
		expect(en.summary).toBe('The response was not strict JSON.');
		expect(en.details).toContain('Expected: {"ok":true}');
		expect(en.details).toContain('Received:');
		expect(en.details).toContain(received);
		expect(en.details).toContain('Code: schema_invalid');
		expect(en.details).not.toContain(HOME_PATH);

		const pt = connectionErrorSurface(
			{
				code: 'schema_invalid',
				message: 'Model response was not valid JSON.',
				detail: '{"ok":false}'
			},
			'pt'
		);
		expect(pt.summary).toBe('A resposta não era JSON estrito.');
		expect(pt.details).toContain('Esperado: {"ok":true}');
		expect(pt.details).toContain('Recebido: {"ok":false}');
		expect(pt.details).not.toContain('Model response was not valid JSON.');
	});

	it('uses Expected/Received for invalid_json connection ping from detail only', () => {
		const surface = connectionErrorSurface(
			{
				code: 'invalid_json',
				message: `Model responded, but the ping payload was not {"ok":true}. ${HOME_PATH}`,
				detail: '{"ok":false,"reason":"nope"}'
			},
			'en'
		);
		expect(surface.details).toContain('Expected: {"ok":true}');
		expect(surface.details).toContain('Received: {"ok":false,"reason":"nope"}');
		expect(surface.details).not.toContain(HOME_PATH);
	});

	it('falls back to unknown for a new Eng code without a Workspace Trust phrase', () => {
		const surface = connectionErrorSurface(
			{ code: 'quota_exhausted', message: 'provider quota exhausted' },
			'en'
		);
		expect(surface.code).toBe('unknown');
		expect(surface.summary).toBe(studioCopy('en').errorSurface.summaries.unknown);
		expect(surface.steps).toHaveLength(3);
	});

	it('keeps raw details including long paths when there is no summary', () => {
		expect(
			formatErrorDetails({
				code: 'unreachable',
				message: `spawn ${DETAIL_PATH} ENOENT`,
				detail: DETAIL_PATH
			})
		).toContain(DETAIL_PATH);
		expect(
			formatErrorDetails({
				code: 'unreachable',
				message: `spawn ${DETAIL_PATH} ENOENT`,
				detail: DETAIL_PATH
			})
		).toContain(`spawn ${DETAIL_PATH} ENOENT`);
	});
});

describe('error surface chrome', () => {
	it('uses the error-container card, not a saturated danger bar', () => {
		const css = read('src/app.css');
		const failNote = css.slice(
			css.indexOf(".status-note[data-tone='fail'] {"),
			css.indexOf('.status-note__label {')
		);
		expect(failNote).toContain('border-radius: var(--md-sys-shape-corner-medium)');
		expect(failNote).toContain('var(--md-sys-color-error-container)');
		expect(failNote).toContain('var(--md-sys-color-on-error-container)');
		expect(failNote).toContain('overflow-wrap: anywhere');
		expect(failNote).not.toContain('var(--danger)');
		expect(failNote).not.toContain('var(--danger-wash)');

		const failNotice = css.slice(
			css.indexOf(".notice[data-tone='fail'] {"),
			css.indexOf('.notice__body {')
		);
		expect(failNotice).toContain('var(--md-sys-color-error-container)');
		expect(failNotice).not.toContain('var(--danger)');

		expect(css).toContain('.error-card {');
		expect(css).toContain('.error-card__pre {');
		expect(css).toContain('overflow-wrap: anywhere');
		expect(css).toContain('max-height: 12rem');
	});

	it('keeps the setup connection error inline with Retest and a named focused group', () => {
		const page = read('src/routes/setup/ai/+page.svelte');
		expect(page).toContain('<ErrorCard');
		expect(page).toContain('id="ai-test-error"');
		expect(page).toContain('onRetry={runTest}');
		expect(page).not.toContain('<Dialog');
		expect(page).not.toContain('role="alert"');
		const card = read('src/lib/components/ErrorCard.svelte');
		expect(card).toContain('role="group"');
		expect(card).toContain('aria-labelledby={titleId}');
		expect(card).toContain('aria-describedby={summaryId}');
		expect(card).toContain('role="alert"');
		expect(card).toContain('tabindex="-1"');
		expect(card).not.toContain('aria-live');
		expect(card).not.toContain('<dialog');
		expect(read('src/lib/components/NoticeRegion.svelte')).toContain('<ErrorGlyph');
	});
});
