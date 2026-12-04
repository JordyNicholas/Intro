import type { RequestHandler } from './$types';
import type { AiConnection } from '$lib/domain/ai-connection';
import type { Application } from '$lib/domain/application';
import type { Profile } from '$lib/domain/profile';
import type { CvTemplate } from '$lib/domain/template';
import { ApplicationSchema, approvedFacts } from '$lib/domain/application';
import { ProfileSchema } from '$lib/domain/profile';
import { safeParse } from 'valibot';
import { getFitReview } from '$lib/fit/review';
import { getTemplate as getCuratedTemplate } from '$lib/domain/template';
import { resolveProvider } from '$lib/ai/registry';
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

	if (!getFitReview(application, profile).complete) {
		return Response.json(
			{
				ok: false,
				code: 'fit_review_required',
				message: 'Complete Fit review for the current posting and profile before drafting.'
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
	const provider = connection && connection.status === 'ready' ? resolveProvider(connection) : null;

	const started = Date.now();
	const result = await tailorCv(
		{
			profile,
			template,
			job: application.job,
			jobSpec: application.jobSpec,
			lang,
			approvedFacts: approvedFacts(application),
			companyFacts: application.companyFacts,
			companyBriefing: application.companyBriefing,
			briefingConnection: connection,
			userNotes: application.companyNotes,
			signal: request.signal
		},
		provider
	);

	return Response.json({
		ok: true,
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
