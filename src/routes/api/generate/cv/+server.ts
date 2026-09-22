import type { RequestHandler } from './$types';
import type { Application } from '$lib/domain/application';
import type { Profile } from '$lib/domain/profile';
import { buildCvHtml } from '$lib/cv/build';
import { getTemplate } from '$lib/domain/template';

export const POST: RequestHandler = async ({ request }) => {
	let body: {
		application?: Application;
		profile?: Profile;
		templateId?: string;
		lang?: 'en' | 'pt';
	};
	try {
		body = await request.json();
	} catch {
		return Response.json(
			{ ok: false, code: 'invalid_json', message: 'Body must be JSON.' },
			{ status: 400 }
		);
	}

	const application = body.application;
	const profile = body.profile;
	if (!application || !profile) {
		return Response.json(
			{
				ok: false,
				code: 'missing_context',
				message: 'Profile and application are required to generate a CV.'
			},
			{ status: 400 }
		);
	}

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

	const template = getTemplate(body.templateId ?? application.templateId);
	const lang = body.lang ?? template.defaultLang ?? 'en';
	const html = buildCvHtml({
		profile,
		template,
		job: application.job,
		lang
	});

	return Response.json({
		ok: true,
		html,
		templateId: template.id,
		lang,
		via: 'deterministic'
	});
};
