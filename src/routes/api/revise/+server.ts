import type { RequestHandler } from './$types';
import type { AiConnection } from '$lib/domain/ai-connection';
import type { Application } from '$lib/domain/application';
import type { Profile } from '$lib/domain/profile';
import { approvedFacts, resolveApplicationLang } from '$lib/domain/application';
import { resolveProvider } from '$lib/ai/registry';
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

	const application = body.application;
	const profile = body.profile;
	const selectedText = body.selectedText?.trim() ?? '';
	const documentKind = body.documentKind === 'cv' ? 'cv' : 'letter';

	if (!application || !profile) {
		return Response.json(
			{
				ok: false,
				code: 'missing_context',
				message: 'Profile and application are required to revise a draft.'
			},
			{ status: 400 }
		);
	}

	const lang =
		body.lang === 'pt' || body.lang === 'en'
			? body.lang
			: resolveApplicationLang(application, 'en');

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
	const provider = connection && connection.status === 'ready' ? resolveProvider(connection) : null;
	const started = Date.now();

	const result = await reviseInPlace(
		{
			profile,
			job: application.job,
			jobSpec: application.jobSpec,
			approvedFacts: approvedFacts(application),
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
		via: result.via,
		fallbackReason: result.fallbackReason,
		latencyMs: Date.now() - started,
		errorCode: result.errorCode,
		trace: result.trace
	});
};
