import { describe, expect, it } from 'vitest';
import { sourceTypeLabel } from './source-type';

describe('sourceTypeLabel', () => {
	it('localizes every company-fact source in EN and PT', () => {
		expect(sourceTypeLabel('job_post', 'en')).toBe('Job post');
		expect(sourceTypeLabel('company_site', 'en')).toBe('Company site');
		expect(sourceTypeLabel('about_page', 'en')).toBe('About page');
		expect(sourceTypeLabel('user_notes', 'en')).toBe('Your notes');
		expect(sourceTypeLabel('linkedin', 'en')).toBe('LinkedIn');

		expect(sourceTypeLabel('job_post', 'pt')).toBe('Anúncio da vaga');
		expect(sourceTypeLabel('company_site', 'pt')).toBe('Site da empresa');
		expect(sourceTypeLabel('about_page', 'pt')).toBe('Página sobre');
		expect(sourceTypeLabel('user_notes', 'pt')).toBe('Suas notas');
		expect(sourceTypeLabel('linkedin', 'pt')).toBe('LinkedIn');
	});

	it('does not show the raw enum slug', () => {
		expect(sourceTypeLabel('job_post', 'en')).not.toBe('job post');
		expect(sourceTypeLabel('job_post', 'pt')).not.toContain('job_post');
	});
});
