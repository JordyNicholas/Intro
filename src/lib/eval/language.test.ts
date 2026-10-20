import { describe, expect, it } from 'vitest';
import { detectLang, langMismatch } from './language';

describe('detectLang', () => {
	it('classifies a Portuguese CV snippet', () => {
		expect(
			detectLang('Formação e experiência com documentação das APIs para a equipa presente.')
		).toBe('pt');
	});

	it('classifies an English CV snippet', () => {
		expect(detectLang('Experience and education with the skills they built and owned.')).toBe('en');
	});

	it('ignores tech tokens alone', () => {
		expect(detectLang('TypeScript PostgreSQL SQL Kubernetes Tableau Figma')).toBe('undetermined');
	});
});

describe('langMismatch', () => {
	it('is true when the resolved lang is pt and the text is English', () => {
		expect(langMismatch('The candidate built the experience and the skills.', 'pt')).toBe(true);
	});

	it('is false when the text matches resolved lang', () => {
		expect(langMismatch('Experiência com documentação para a equipa presente.', 'pt')).toBe(false);
	});
});
