import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GENERATION_FIXTURES } from './generation-view.fixtures';
import {
	generationCopy,
	htmlToMarkdown,
	claimKey,
	markUnsupportedClaims,
	normalizeStatusCode,
	renderSectionHtml,
	stageStateMessage,
	statusMessage,
	unsupportedWithoutSpan,
	viewFromOutcome,
	warningMessage
} from './generation-view';

const desk = readFileSync(
	resolve(import.meta.dirname, '../../routes/app/applications/[id]/+page.svelte'),
	'utf8'
);

describe('generation-view adapter', () => {
	it('maps E-F2a codes to bilingual copy and unknown to generic', () => {
		expect(statusMessage('rate_limited', 'en')).toBe(
			'Provider rate limit reached. Try again shortly.'
		);
		expect(statusMessage('rate_limited', 'pt')).toBe(
			'Limite do provedor atingido. Tente em instantes.'
		);
		expect(statusMessage(null, 'en')).toBe(generationCopy('en').status.ok);
		expect(statusMessage('timeout', 'pt')).toContain('rascunho básico');
		expect(statusMessage('unauthorized', 'en')).toContain('rejected the key');
		expect(statusMessage('schema_invalid', 'en')).toContain("wasn't usable");
		expect(statusMessage('model_not_found', 'en')).toContain('model was not found');
		expect(statusMessage('unreachable', 'pt')).toContain('provedor');
		expect(statusMessage('cli_workspace_trust', 'en')).toMatch(/workspace trust/i);
		expect(statusMessage('cli_workspace_trust', 'pt')).toMatch(/confiança/i);
		expect(statusMessage('aborted', 'pt')).toBe('Geração cancelada');
		expect(statusMessage('aborted', 'en')).toBe('Generation cancelled');
		expect(generationCopy('en').noticeLabel).toBe('Notice');
		expect(generationCopy('pt').noticeLabel).toBe('Aviso');
		expect(generationCopy('pt').statusLabel).toBe('Estado');
		expect(statusMessage('provider_exploded', 'pt')).toBe(
			'Algo não saiu como esperado nesta etapa.'
		);
		expect(statusMessage('provider_exploded', 'en')).not.toContain('provider_exploded');
		expect(normalizeStatusCode('schema_invalid')).toBe('schema_invalid');
		expect(normalizeStatusCode('nope')).toBe('unknown');
		expect(normalizeStatusCode(null)).toBe('ok');
	});

	it('never echoes a server message string', () => {
		const view = viewFromOutcome({
			ok: false,
			code: 'rate_limited',
			errorCode: 'rate_limited'
		});
		expect(JSON.stringify(view)).not.toContain('Body must be JSON');
		expect(statusMessage(view.status.code, 'en')).toBe(generationCopy('en').status.rate_limited);
	});

	it('marks unsupported claims with a span and lists those without', () => {
		const marked = GENERATION_FIXTURES.okMarked.sections[0];
		const parts = markUnsupportedClaims(marked.content, marked.claims);
		expect(parts.some((part) => part.type === 'mark' && part.value === 'cut incident time')).toBe(
			true
		);
		const html = renderSectionHtml(marked, 'pt');
		expect(html).toContain('<mark');
		expect(html).toContain('aria-describedby="claim-cv-0-0"');
		expect(html).toContain('id="claim-cv-0-0"');
		expect(html).toContain(generationCopy('pt').unsupportedMark);
		expect(html).toContain('<strong>platform reliability</strong>');
		expect(renderSectionHtml(marked, 'en', 'letter', 0)).toContain(
			'aria-describedby="claim-letter-0-0"'
		);
		expect(claimKey(marked.claims[0]!, 0, 0, 'cv')).toBe('claim-cv-0-0');
		expect(claimKey(marked.claims[0]!, 0, 0, 'cv')).not.toBe(
			claimKey(marked.claims[0]!, 0, 1, 'cv')
		);
		const spaced = { ...marked, id: 'a b' };
		const dashed = { ...marked, id: 'a-b' };
		expect(renderSectionHtml(spaced, 'en', 'cv', 0)).toContain('id="claim-cv-0-0"');
		expect(renderSectionHtml(dashed, 'en', 'cv', 1)).toContain('id="claim-cv-1-0"');
		expect(renderSectionHtml(spaced, 'en', 'cv', 0)).not.toContain('claim-cv-a-b');

		const listed = GENERATION_FIXTURES.unsupportedList.sections[0];
		expect(unsupportedWithoutSpan(listed.claims).map((claim) => claim.text)).toEqual([
			'Cut MTTR by 40%.'
		]);
		expect(generationCopy('pt').unsupportedList).toBe('Sem respaldo no histórico');
	});

	it('passes through the real E-F2a envelope and maps abort', () => {
		const envelope = viewFromOutcome({
			ok: true,
			via: 'llm',
			sections: GENERATION_FIXTURES.okMarked.sections,
			status: GENERATION_FIXTURES.okMarked.status,
			stages: [...GENERATION_FIXTURES.okMarked.stages]
		});
		expect(envelope.sections).toEqual(GENERATION_FIXTURES.okMarked.sections);
		expect(envelope.status.source).toBe('llm');
		expect(envelope.status.code).toBeNull();
		expect(envelope.stages).toEqual([{ step: 'tailor_cv', state: 'ok' }]);

		const aborted = viewFromOutcome({ aborted: true });
		expect(aborted.status.code).toBe('aborted');
		expect(aborted.stages[0]?.state).toBe('error');
		expect(aborted.stages[0]?.errorCode).toBe('aborted');
		expect(stageStateMessage(aborted.stages[0]!, 'en')).toBe('Cancelled');
		expect(stageStateMessage(aborted.stages[0]!, 'pt')).toBe('Cancelada');
		expect(
			viewFromOutcome({ ok: true, via: 'deterministic', html: '<p>Jane</p>' }).status.source
		).toBe('fallback');
		expect(htmlToMarkdown('<p>Hello</p><p>World</p>')).toContain('Hello');
		expect(warningMessage('truncated', 'pt')).toContain('truncada');
	});

	it('wires the adapter into the application result desk', () => {
		expect(desk).toContain("from '$lib/ui/generation-view'");
		expect(desk).toContain('TailorReviseView');
		expect(desk).toContain('const signal = cvWait.signal');
		expect(desk).toContain('const signal = letterWait.signal');
		expect(desk).toContain('onCancelCv={cancelCv}');
		expect(desk).toContain('onCancelLetter={cancelLetter}');
		expect(desk).toContain('data.sections');
		expect(desk).toContain('data.status');
		expect(desk).toContain('data.stages');
		expect(Object.keys(GENERATION_FIXTURES)).toEqual(
			expect.arrayContaining([
				'okMarked',
				'unsupportedList',
				'fallback',
				'rateLimited',
				'timeout',
				'unauthorized',
				'schemaInvalid',
				'aborted',
				'unknown',
				'warnings',
				'coverage',
				'running'
			])
		);
	});
});
