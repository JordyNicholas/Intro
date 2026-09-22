import type { RequestHandler } from './$types';
import { structureProfileFromText } from '$lib/profile/structure';

export const POST: RequestHandler = async ({ request }) => {
	let body: { text?: string; label?: string };
	try {
		body = (await request.json()) as { text?: string; label?: string };
	} catch {
		return Response.json(
			{ ok: false, code: 'invalid_json', message: 'Body must be JSON.' },
			{ status: 400 }
		);
	}

	const text = body.text?.trim() ?? '';
	if (text.length < 40) {
		return Response.json(
			{
				ok: false,
				code: 'too_short',
				message: 'Paste more profile text (at least a few lines from your CV or LinkedIn).'
			},
			{ status: 422 }
		);
	}

	const profile = structureProfileFromText(text, {
		source: { kind: 'paste', label: body.label?.trim() || 'Pasted profile' }
	});

	return Response.json({ ok: true, profile });
};
