import type { ApplicationLang, CompanyFact } from '$lib/domain/application';

const EN: Record<CompanyFact['sourceType'], string> = {
	job_post: 'Job post',
	company_site: 'Company site',
	about_page: 'About page',
	user_notes: 'Your notes',
	linkedin: 'LinkedIn'
};

const PT: Record<CompanyFact['sourceType'], string> = {
	job_post: 'Anúncio da vaga',
	company_site: 'Site da empresa',
	about_page: 'Página sobre',
	user_notes: 'Suas notas',
	linkedin: 'LinkedIn'
};

export function sourceTypeLabel(
	sourceType: CompanyFact['sourceType'],
	lang: ApplicationLang
): string {
	return (lang === 'pt' ? PT : EN)[sourceType];
}
