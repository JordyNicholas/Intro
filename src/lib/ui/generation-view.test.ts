import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
	GENERATION_FIXTURES,
	generationCopy,
	htmlToMarkdown,
	markUnsupportedClaims,
	normalizeStatusCode,
	renderSectionHtml,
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
	it('maps known codes to bilingual actionable copy and unknown to generic', () => {
		expect(statusMessage('rate_limited', 'en')).toBe(
			'Provider rate limit reached. Try again shortly.'
		);
		expect(statusMessage('rate_limited', 'pt')).toBe(
			'Limite do provedor atingido. Tente em instantes.'
		);
		expect(statusMessage('timeout', 'pt')).toContain('rascunho básico');
		expect(statusMessage('unauthorized', 'en')).toContain('rejected the key');
		expect(statusMessage('schema_invalid', 'en')).toContain("wasn't usable");
		expect(statusMessage('aborted', 'pt')).toBe('Geração cancelada');
		expect(statusMessage('aborted', 'en')).toBe('Generation cancelled');
		expect(statusMessage('provider_exploded', 'pt')).toBe(
			'Algo não saiu como esperado nesta etapa.'
		);
		expect(statusMessage('provider_exploded', 'en')).not.toContain('provider_exploded');
		expect(normalizeStatusCode('schema_invalid')).toBe('schema_invalid');
		expect(normalizeStatusCode('nope')).toBe('unknown');
	});

	it('never echoes a server message string', () => {
		const view = viewFromOutcome({
			lang: 'en',
			ok: false,
			code: 'rate_limited',
			errorCode: 'rate_limited'
		});
		expect(JSON.stringify(view)).not.toContain('Body must be JSON');
		expect(statusMessage(view.status.code, 'en')).toBe(generationCopy('en').status.rate_limited);
	});

	it('marks unsupported claims with a span and lists those without', () => {
		const marked = GENERATION_FIXTURES.okMarked.sections[0];
		const parts = markUnsupportedClaims(marked.markdown, marked.claims);
		expect(parts.some((part) => part.type === 'mark' && part.value === 'cut incident time')).toBe(
			true
		);
		const html = renderSectionHtml(marked, 'pt');
		expect(html).toContain('<mark');
		expect(html).toContain('aria-describedby="claim-c-span"');
		expect(html).toContain(generationCopy('pt').unsupportedMark);
		expect(html).toContain('<strong>platform reliability</strong>');

		const listed = GENERATION_FIXTURES.unsupportedList.sections[0];
		expect(unsupportedWithoutSpan(listed.claims).map((claim) => claim.text)).toEqual([
			'Cut MTTR by 40%.'
		]);
		expect(generationCopy('pt').unsupportedList).toBe('Sem respaldo no histórico');
	});

	it('maps generate outcomes and abort onto the view model', () => {
		expect(viewFromOutcome({ lang: 'en', aborted: true }).status.code).toBe('aborted');
		expect(
			viewFromOutcome({ lang: 'en', ok: true, via: 'deterministic', html: '<p>Jane</p>' }).status
				.source
		).toBe('fallback');
		expect(
			viewFromOutcome({ lang: 'en', ok: true, via: 'llm', html: '<p>Jane</p>' }).status.source
		).toBe('llm');
		expect(htmlToMarkdown('<p>Hello</p><p>World</p>')).toContain('Hello');
		expect(warningMessage('truncated', 'pt')).toContain('truncada');
	});

	it('wires the adapter into the application result desk', () => {
		expect(desk).toContain("from '$lib/ui/generation-view'");
		expect(desk).toContain('GenerationView');
		expect(desk).toContain('signal: cvWait.signal');
		expect(desk).toContain('signal: letterWait.signal');
		expect(desk).toContain('onCancel={cancelCv}');
		expect(desk).toContain('onCancel={cancelLetter}');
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
				'running'
			])
		);
	});
});
