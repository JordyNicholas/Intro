import { createApplication } from '$lib/domain/application';
import { emptyProfile } from '$lib/domain/profile';
import { getTemplate } from '$lib/domain/template';
import { buildDraftApproval } from '$lib/fit/draft-approval';
import { completeFitReview, getFitReview } from '$lib/fit/review';
import { deriveApplicationJobSpec } from '$lib/job/application-job-spec';

export const writingExamples = [
	{
		lang: 'en' as const,
		templateId: 'stanford-career',
		titles: ['Analyst', 'Assistant'],
		degree: 'Engineering',
		summary:
			'Software engineer with experience in TypeScript checks in staging and documenting SQL checks with the team. Interested in reliable delivery and clear documentation.',
		bullets: [
			'Automated TypeScript checks in staging, from 18 to 7 minutes.',
			'Documented 9 SQL checks with the team.'
		],
		posting: 'Requirements: TypeScript, SQL and Kubernetes.'
	},
	{
		lang: 'pt' as const,
		templateId: 'br-estrategico',
		titles: ['Analista', 'Assistente'],
		degree: 'Engenharia',
		summary:
			'Desenvolvedor com experiência em verificações TypeScript em homologação e documentação de verificações SQL com a equipe. Interesse em entregas confiáveis e documentação clara.',
		bullets: [
			'Automatizou verificações TypeScript em homologação, de 18 para 7 minutos.',
			'Documentou 9 verificações SQL com a equipe.'
		],
		posting: 'Requisitos: TypeScript, SQL e Kubernetes.'
	}
];

export async function writingInput(example: (typeof writingExamples)[number]) {
	const template = getTemplate(example.templateId);
	const profile = emptyProfile({
		identity: { fullName: 'Alex Example' },
		summary: example.summary,
		experience: example.bullets.map((bullet, i) => ({
			id: `role-${i}`,
			company: 'Studio Alpha',
			title: example.titles[i]!,
			start: i ? '2022' : '2024',
			end: i ? '2023' : '2025',
			bullets: [bullet]
		})),
		education: [{ id: 'edu', school: 'Example College', degree: example.degree, details: [] }],
		skills: ['TypeScript', 'SQL']
	});
	const job = {
		source: 'paste' as const,
		rawText: example.posting,
		companyName: 'Studio Beta',
		keywords: ['TypeScript', 'SQL', 'Kubernetes']
	};
	const jobSpec = {
		...deriveApplicationJobSpec(job),
		mustHave: ['TypeScript', 'SQL', 'Kubernetes'],
		edited: true
	};
	const application = createApplication({ job, jobSpec, outputs: ['cv'], fit: true });
	application.fitReview = {
		decisions: getFitReview(application, profile).rows.map(({ fingerprint, item }) => ({
			fingerprint,
			disposition:
				item.status === 'evidenced' ? 'supported' : item.status === 'weak' ? 'partial' : 'gap'
		}))
	};
	application.fitReview = completeFitReview(getFitReview(application, profile)) ?? undefined;
	const approval = await buildDraftApproval(application, profile);
	if (!approval.ok) throw new Error(approval.code);
	return {
		profile,
		job,
		jobSpec,
		template,
		lang: example.lang,
		experienceApproval: { application, snapshot: approval.snapshot }
	};
}
