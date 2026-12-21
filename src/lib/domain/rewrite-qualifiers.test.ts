import { describe, expect, it } from 'vitest';
import { preservesCvRewriteQualifiers } from './rewrite-qualifiers';

describe('CV rewrite qualifier retention', () => {
	it.each([
		[
			'Co-developed a Python retry script with one teammate in a test sandbox, reducing reruns from 24 to 15 per week.',
			'Co-developed a Python retry script with one teammate, reducing reruns from 24 to 15 per week.'
		],
		[
			'Em ambiente de testes, codesenvolvi um script com uma colega e reduzi as reexecuções de 24 para 15 por semana.',
			'Em produção, desenvolvi um script com uma colega e reduzi as reexecuções de 24 para 15 por semana.'
		],
		['Automated checks in staging.', 'Automated checks in staging and in production.'],
		['Automated checks in staging.', 'Automated checks in staging; did not deploy in production.'],
		['Did not deploy in production.', 'Did deploy in production.'],
		[
			'Reduced staging retries to 15. Cut production deployments to 9.',
			'Reduced staging retries to 9. Cut production deployments to 15.'
		],
		[
			'Reduced retries in staging and production clusters.',
			'Reduced production retries in staging and production clusters.'
		],
		['Drafted a support guide.', 'Co-authored a support guide.'],
		['Co-developed smoke checks.', 'Built smoke checks single-handedly.']
	])('does not offer %s → %s', (original, proposal) => {
		expect(preservesCvRewriteQualifiers(original, proposal)).toBe(false);
	});

	it.each([
		[
			'Co-developed a script with one teammate in a test sandbox, which reduced retries from 24 to 15 per week.',
			'Jointly developed a script with one teammate in a test sandbox; retries fell from 24 to 15 per week.',
			false
		],
		[
			'Co-developed a script with one teammate in a test sandbox, which reduced retries from 24 to 15 per week.',
			'Jointly developed a script with one teammate in a test sandbox, cutting retries from 24 to 15 per week.',
			true
		],
		[
			'Em ambiente de testes, codesenvolvi um script com uma colega e reduzi as reexecuções de 24 para 15 por semana.',
			'Codesenvolvi um script com uma colega em ambiente de testes, reduzindo reexecuções de 24 para 15 por semana.',
			true
		],
		['Drafted handover notes for support workflows.', 'Wrote support handover notes.', true],
		['Built an app at Sandbox Labs.', 'Built an app for Sandbox Labs.', true]
	])('handles %s → %s', (original, proposal, allowed) => {
		expect(preservesCvRewriteQualifiers(original, proposal)).toBe(allowed);
	});
});
