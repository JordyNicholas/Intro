import type { RequestHandler } from './$types';
import type { AiConnection } from '$lib/domain/ai-connection';
import type { Application } from '$lib/domain/application';
import type { Profile } from '$lib/domain/profile';
import { ApplicationSchema, resolveApplicationLang } from '$lib/domain/application';
import { ProfileSchema } from '$lib/domain/profile';
import { safeParse } from 'valibot';
import { buildDraftApproval, draftEmployerFacts } from '$lib/fit/draft-approval';
import { resolveProvider } from '$lib/ai/registry';
import {
	isReadyTailoringConnection,
	providerRequiredResponse
} from '$lib/ai/draft-generation-policy';
import { reviseInPlace } from '$lib/ai/revise';
import { isRewriteAction } from '$lib/domain/rewrite';

export const POST: RequestHandler = async ({ request }) => {
	let body: {
		application?: Application;
		profile?: Profile;
		connection?: AiConnection | null;
		lang?: 'en' | 'pt';
		documentKind?: 'letter' | 'cv';
		action?: unknown;
		selectedText?: string;
		surroundingText?: string;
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
				message: 'Profile and application are required to revise a draft.'
			},
			{ status: 400 }
		);
	}

	const application = appInput.output;
	const profile = profileInput.output;
	const selectedText = typeof body.selectedText === 'string' ? body.selectedText.trim() : '';
	const documentKind = body.documentKind === 'cv' ? 'cv' : 'letter';
	const approval = await buildDraftApproval(application, profile);
	if (!approval.ok) {
		return Response.json(
			{ ok: false, code: 'fit_review_required', message: 'Complete Fit review before revising.' },
			{ status: 409 }
		);
	}

	const lang = resolveApplicationLang(
		application,
		body.lang === 'pt' || body.lang === 'en' ? body.lang : 'en'
	);

	if (selectedText.length < 12) {
		return Response.json(
			{
				ok: false,
				code: 'selection_too_short',
				message: 'Select a longer passage to rewrite (at least a sentence).'
			},
			{ status: 422 }
		);
	}

	const action = body.action === undefined ? 'rewrite' : body.action;
	if (!isRewriteAction(action)) {
		return Response.json(
			{ ok: false, code: 'invalid_rewrite_action', message: 'Choose a supported rewrite action.' },
			{ status: 422 }
		);
	}

	const connection = body.connection ?? null;
	const provider = isReadyTailoringConnection(connection) ? resolveProvider(connection) : null;
	if (!provider) return providerRequiredResponse();
	const started = Date.now();

	const result = await reviseInPlace(
		{
			profile,
			job: application.job,
			jobSpec: application.jobSpec,
			approvedFacts: draftEmployerFacts(approval.snapshot),
			companyBriefing: application.companyBriefing,
			lang,
			documentKind,
			action,
			selectedText,
			surroundingText: body.surroundingText,
			templateId: application.templateId,
			letterTemplateId: application.letterTemplateId,
			signal: request.signal
		},
		provider
	);

	return Response.json({
		ok: true,
		text: result.text,
		draftApproval: approval.snapshot.receipt,
		via: result.via,
		fallbackReason: result.fallbackReason,
		latencyMs: Date.now() - started,
		errorCode: result.errorCode,
		trace: result.trace
	});
};
