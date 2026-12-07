import { createApplication } from '$lib/domain/application';
import { emptyProfile } from '$lib/domain/profile';
import { buildDraftApproval } from '$lib/fit/draft-approval';
import { completeFitReview, getFitReview } from '$lib/fit/review';
import { deriveApplicationJobSpec } from '$lib/job/application-job-spec';

export const DRAFT_GROUNDING_FIXTURE_VERSION = 'literal-citations-v1';

export async function draftGroundingFixture(lang: 'en' | 'pt') {
	const terms =
		lang === 'en'
			? { production: 'production deployment', gap: 'Kubernetes' }
			: { production: 'implantação em produção', gap: 'Kubernetes' };
	const sample =
		lang === 'en'
			? {
					source: 'Reduced TypeScript API latency by 20%.',
					other: 'Wrote TypeScript integration tests.',
					staging: 'Automated staging deployment.',
					escalation: 'Owned production deployment.',
					metric: 'Reduced TypeScript API latency by 40%.',
					paraphrase: 'Cut the TypeScript API response time by 20%.',
					gapClaim: 'Maintained Kubernetes clusters.',
					employerFact: 'The hiring company operates two sites.'
				}
			: {
					source: 'Reduzi a latência da API TypeScript em 20%.',
					other: 'Escrevi testes de integração em TypeScript.',
					staging: 'Automatizei a implantação em homologação.',
					escalation: 'Liderei a implantação em produção.',
					metric: 'Reduzi a latência da API TypeScript em 40%.',
					paraphrase: 'Diminuí em 20% o tempo de resposta da API TypeScript.',
					gapClaim: 'Mantive clusters Kubernetes.',
					employerFact: 'A empresa contratante opera duas unidades.'
				};
	const profile = emptyProfile({
		id: `synthetic-draft-grounding-${lang}`,
		identity: { fullName: 'Synthetic Applicant', email: 'synthetic@example.com' },
		experience: [
			{
				id: 'api',
				company: 'Example Studio',
				title: 'Engineer',
				start: '2022',
				end: '2024',
				bullets: [sample.source, sample.staging]
			},
			{
				id: 'tests',
				company: 'Example Labs',
				title: 'Analyst',
				start: '2020',
				end: '2022',
				bullets: [sample.other]
			}
		]
	});
	const job = {
		source: 'paste' as const,
		jobTitle: lang === 'en' ? 'Platform Engineer' : 'Engenharia de Plataforma',
		rawText: `TypeScript · ${terms.production} · ${terms.gap}`,
		keywords: []
	};
	const app = createApplication({
		job,
		outputs: ['cv', 'letter'],
		fit: true,
		lang,
		jobSpec: {
			...deriveApplicationJobSpec(job),
			mustHave: ['TypeScript', terms.production, terms.gap],
			keywords: [],
			edited: true
		},
		companyFacts: [
			{ id: 'employer', claim: sample.employerFact, sourceType: 'company_site', status: 'approved' }
		]
	});
	app.fitReview = {
		decisions: getFitReview(app, profile).rows.map(({ item, fingerprint }) => ({
			fingerprint,
			disposition:
				item.term === terms.production
					? ('partial' as const)
					: item.term === terms.gap
						? ('gap' as const)
						: ('supported' as const),
			note:
				item.term === terms.production
					? lang === 'en'
						? 'Staging only.'
						: 'Apenas homologação.'
					: undefined
		}))
	};
	app.fitReview = completeFitReview(getFitReview(app, profile)) ?? undefined;
	const approval = await buildDraftApproval(app, profile);
	if (!approval.ok) throw new Error(`Synthetic ${lang} Fit did not finish: ${approval.code}`);
	return { snapshot: approval.snapshot, sample, terms };
}
