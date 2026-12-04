import type { RequestHandler } from './$types';
import type { AiConnection } from '$lib/domain/ai-connection';
import type { Application } from '$lib/domain/application';
import type { Profile } from '$lib/domain/profile';
import { ApplicationSchema, approvedFacts } from '$lib/domain/application';
import { ProfileSchema } from '$lib/domain/profile';
import { safeParse } from 'valibot';
import { getFitReview } from '$lib/fit/review';
import { resolveProvider } from '$lib/ai/registry';
import { tailorLetter } from '$lib/letter/tailor';
import type { LetterLang } from '$lib/letter/build';

export const POST: RequestHandler = async ({ request }) => {
	let body: {
		application?: Application;
		profile?: Profile;
		connection?: AiConnection | null;
		lang?: LetterLang;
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
				message: 'Profile and application are required to generate a letter.'
			},
			{ status: 400 }
		);
	}

	const application = appInput.output;
	const profile = profileInput.output;
	if (!application.outputs.includes('letter')) {
		return Response.json(
			{
				ok: false,
				code: 'output_disabled',
				message: 'This application does not include a cover letter output.'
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

	const lang: LetterLang =
		body.lang === 'pt' || body.lang === 'en'
			? body.lang
			: application.lang === 'pt' || application.lang === 'en'
				? application.lang
				: application.letterLang === 'pt' || application.cvLang === 'pt'
					? 'pt'
					: 'en';
	const facts = approvedFacts(application);
	const connection = body.connection ?? null;
	const provider = connection && connection.status === 'ready' ? resolveProvider(connection) : null;

	const started = Date.now();
	const letter = await tailorLetter(
		{
			profile,
			job: application.job,
			jobSpec: application.jobSpec,
			approvedFacts: facts,
			companyFacts: application.companyFacts,
			companyBriefing: application.companyBriefing,
			briefingConnection: connection,
			userNotes: application.companyNotes,
			lang,
			templateId: application.letterTemplateId,
			signal: request.signal
		},
		provider
	);

	if (letter.blockedReason === 'missing_job_title' || !letter.html) {
		return Response.json(
			{
				ok: false,
				code: 'missing_job_title',
				message:
					'Add a job title before generating the letter. The first sentence has to name the role.'
			},
			{ status: 422 }
		);
	}

	return Response.json({
		ok: true,
		html: letter.html,
		plainText: letter.plainText,
		via: letter.via,
		fallbackReason: letter.fallbackReason,
		latencyMs: Date.now() - started,
		lang,
		letterTemplateId: letter.templateId,
		companyBriefing: letter.companyBriefing,
		errorCode: letter.errorCode,
		trace: letter.trace,
		sections: letter.sections,
		status: letter.status,
		stages: letter.stages
	});
};
