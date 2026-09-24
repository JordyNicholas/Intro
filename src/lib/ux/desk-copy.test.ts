import { describe, expect, it } from 'vitest';
import { deskCopy, deskFailure, type DeskChromeCopy } from './desk-copy';

const BUTTONS: Array<keyof DeskChromeCopy> = [
	'continueToGenerate',
	'approveClaim',
	'rejectClaim',
	'showFacts',
	'showDraft'
];

describe('desk chrome copy', () => {
	it('gives English and Portuguese the same controls without an apology', () => {
		const en = deskCopy('en');
		const pt = deskCopy('pt');
		expect(Object.keys(en)).toEqual(Object.keys(pt));
		for (const key of Object.keys(en) as Array<keyof DeskChromeCopy>) {
			expect(en[key]).not.toMatch(/\b(please|sorry)\b/i);
			expect(pt[key]).not.toMatch(/\b(por favor|desculpe|desculpa)\b/i);
			expect(en[key].length).toBeGreaterThan(0);
			expect(pt[key].length).toBeGreaterThan(0);
		}
		expect(en.approveClaim).toBe('Approve this claim');
		expect(en.rejectClaim).toBe('Reject this claim');
		expect(pt.approveClaim).toMatch(/^Aprovar /);
		expect(pt.rejectClaim).toMatch(/^Rejeitar /);
		expect(en.continueToGenerate).not.toMatch(/\b(OK|Done)\b/);
		for (const key of BUTTONS) {
			expect(en[key]).not.toMatch(/\b(Appr\.|Rej\.)/);
			expect(pt[key].split(' ').length).toBeLessThan(8);
			expect(en[key].split(' ').length).toBeLessThan(8);
		}
	});

	it('drops an apology and keeps a specific failure', () => {
		expect(deskFailure('Could not generate the CV.', 'Please try again.')).toBe(
			'Could not generate the CV.'
		);
		expect(deskFailure('Could not generate the CV.', 'Sorry, the model failed.')).toBe(
			'Could not generate the CV.'
		);
		expect(deskFailure('Não foi possível gerar o CV.', 'Desculpe, falhou.')).toBe(
			'Não foi possível gerar o CV.'
		);
		expect(
			deskFailure('Could not generate the letter.', 'Add a job title before generating the letter.')
		).toBe('Add a job title before generating the letter.');
	});
});
