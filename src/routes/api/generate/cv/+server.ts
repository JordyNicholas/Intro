import type { RequestHandler } from './$types';
import type { AiConnection } from '$lib/domain/ai-connection';
import type { Application } from '$lib/domain/application';
import type { Profile } from '$lib/domain/profile';
import type { CvTemplate } from '$lib/domain/template';
import { ApplicationSchema } from '$lib/domain/application';
import { ProfileSchema } from '$lib/domain/profile';
import { safeParse } from 'valibot';
import { buildDraftApproval, draftEmployerFacts } from '$lib/fit/draft-approval';
import { getTemplate as getCuratedTemplate } from '$lib/domain/template';
import { resolveProvider } from '$lib/ai/registry';
import {
	isExplicitManualConnection,
	isReadyTailoringConnection,
	providerRequiredResponse,
	rejectedDraftResponse
} from '$lib/ai/draft-generation-policy';
import { tailorCv } from '$lib/cv/tailor';

export const POST: RequestHandler = async ({ request }) => {
	let body: {
		application?: Application;
		profile?: Profile;
		connection?: AiConnection | null;
		templateId?: string;
		template?: CvTemplate;
		lang?: 'en' | 'pt';
	};
	try {
		body = await request.json();
	} catch {
		return Response.json(
			{ ok: false, code: 'invalid_json', message: 'Body must be JSON.', errorCode: 'invalid_json' },
			{ status: 400 }
		);
	}

	const appInput = safeParse(ApplicationSchema, body?.application);
	const profileInput = safeParse(ProfileSchema, body?.profile);
	if (!appInput.success || !profileInput.success) {
		return Response.json(
			{
				ok: false,
				code: 'missing_context',
				message: 'Profile and application are required to generate a CV.'
			},
			{ status: 400 }
		);
	}

	const application = appInput.output;
	const profile = profileInput.output;
	if (!application.outputs.includes('cv')) {
		return Response.json(
			{
				ok: false,
				code: 'output_disabled',
				message: 'This application does not include a CV output.'
			},
			{ status: 422 }
		);
	}

	const approval = await buildDraftApproval(application, profile);
	if (!approval.ok) {
		return Response.json(
			{
				ok: false,
				code: approval.code,
				message:
					approval.code === 'unresolved_evidence'
						? 'A Fit quote could not be tied to one profile entry. Review the profile and Fit before drafting.'
						: 'Complete Fit review for the current posting and profile before drafting.'
			},
			{ status: 409 }
		);
	}

	const templateId = body.templateId ?? application.templateId;
	const template =
		body.template && (!templateId || body.template.id === templateId)
			? body.template
			: getCuratedTemplate(templateId);
	const lang =
		body.lang === 'pt' || body.lang === 'en'
			? body.lang
			: application.lang === 'pt' || application.lang === 'en'
				? application.lang
				: application.cvLang === 'pt' || application.letterLang === 'pt'
					? 'pt'
					: (template.defaultLang ?? 'en');
	const connection = body.connection ?? null;
	const manual = isExplicitManualConnection(connection);
	const provider = isReadyTailoringConnection(connection) ? resolveProvider(connection) : null;
	if (!manual && !provider) return providerRequiredResponse();

	const facts = draftEmployerFacts(approval.snapshot);
	const started = Date.now();
	const result = await tailorCv(
		{
			profile,
			template,
			experienceApproval: { application, snapshot: approval.snapshot },
			job: application.job,
			jobSpec: application.jobSpec,
			lang,
			approvedFacts: facts,
			companyFacts: facts,
			companyBriefing: application.companyBriefing,
			briefingConnection: connection,
			userNotes: application.companyNotes,
			signal: request.signal
		},
		provider
	);

	if (!manual && result.via !== 'llm') return rejectedDraftResponse(result);

	return Response.json({
		ok: true,
		draftApproval: approval.snapshot.receipt,
		html: result.html,
		templateId: result.templateId,
		lang: result.lang,
		via: result.via,
		fallbackReason: result.fallbackReason,
		latencyMs: Date.now() - started,
		companyBriefing: result.companyBriefing,
		errorCode: result.errorCode,
		trace: result.trace,
		sections: result.sections,
		status: result.status,
		stages: result.stages
	});
};
