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

describe('error surface mapper', () => {
	it('maps known codes to a short EN title, summary, and 1–3 steps', () => {
		const en = studioCopy('en');
		expect(en.setup.couldNotConnect).toBe('Couldn’t connect');
		for (const code of ERROR_SURFACE_CODES) {
			const surface = connectionErrorSurface(
				{ code, message: `raw ${code}`, detail: '/opt/cursor/agent/bin/agent' },
				'en'
			);
			expect(surface.title).toBe('Couldn’t connect');
			expect(surface.summary).toBe(en.errorSurface.summaries[code]);
			expect(surface.summary.includes('\n')).toBe(false);
			expect(surface.steps.length).toBeGreaterThanOrEqual(1);
			expect(surface.steps.length).toBeLessThanOrEqual(3);
			expect(surface.details).toContain(`Code: ${code}`);
			expect(surface.details).toContain('/opt/cursor/agent/bin/agent');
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

	it('maps Cursor CLI Workspace Trust from a dedicated code or the message text', () => {
		expect(resolveErrorSurfaceCode('cli_workspace_trust')).toBe('workspace_trust');
		expect(resolveErrorSurfaceCode('workspace_trust')).toBe('workspace_trust');
		expect(resolveErrorSurfaceCode('workspace_trust_required')).toBe('workspace_trust');
		expect(resolveErrorSurfaceCode('workspace-trust-required')).toBe('workspace_trust');
		expect(resolveErrorSurfaceCode('unreachable', 'Workspace Trust Required')).toBe(
			'workspace_trust'
		);
		expect(
			resolveErrorSurfaceCode('unreachable', 'Do you trust the contents of this directory?')
		).toBe('workspace_trust');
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
		expect(fromMessage.code).toBe('workspace_trust');
		expect(fromMessage.summary).toBe('O Cursor CLI pede confiança na pasta.');
		expect(fromMessage.steps[0]).toContain('--trust');
	});

	it('explains schema_invalid as not strict JSON and shows expected ping next to received', () => {
		const received = 'sure, here is some prose\nnot json';
		const en = connectionErrorSurface(
			{
				code: 'schema_invalid',
				message: 'Model response was not valid JSON.',
				detail: received
			},
			'en'
		);
		expect(en.summary).toBe('The response was not strict JSON.');
		expect(en.details).toContain('Expected: {"ok":true}');
		expect(en.details).toContain('Received:');
		expect(en.details).toContain(received);
		expect(en.details).toContain('Code: schema_invalid');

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

	it('keeps raw details including long paths', () => {
		const path = '/home/jane/.local/share/cursor/agent/bin/agent-linux-x64';
		expect(
			formatErrorDetails({
				code: 'unreachable',
				message: `spawn ${path} ENOENT`,
				detail: path
			})
		).toContain(path);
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

	it('keeps the setup connection error inline with Retest and a details disclosure', () => {
		const page = read('src/routes/setup/ai/+page.svelte');
		expect(page).toContain('<ErrorCard');
		expect(page).toContain('id="ai-test-error"');
		expect(page).toContain('onRetry={runTest}');
		expect(page).not.toContain('<Dialog');
		expect(page).not.toContain('role="alert"');
		const card = read('src/lib/components/ErrorCard.svelte');
		expect(card).toContain('aria-live="polite"');
		expect(card).toContain('aria-expanded={expanded}');
		expect(card).toContain('aria-controls={detailsId}');
		expect(card).not.toContain('role="alert"');
		expect(card).not.toContain('<dialog');
		expect(read('src/lib/components/NoticeRegion.svelte')).toContain('<ErrorGlyph');
	});
});
