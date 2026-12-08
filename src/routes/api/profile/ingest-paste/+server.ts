import {
	detectMappedProfileLanguage,
	mappedProfileLanguageBlock,
	profileLanguageBlock
} from '$lib/profile/import-language';
import type { RequestHandler } from './$types';
import type { AiConnection } from '$lib/domain/ai-connection';
import { structureProfileFromText } from '$lib/profile/structure';
import { normalizeProfileWithLlm, providerFromConnection } from '$lib/profile/normalize-with-llm';

export const POST: RequestHandler = async ({ request }) => {
	let body: {
		text?: string;
		label?: string;
		source?: 'cv' | 'linkedin';
		assist?: boolean;
		connection?: AiConnection | null;
		lang?: 'en' | 'pt';
		profileLang?: 'en' | 'pt';
	};
	try {
		body = (await request.json()) as typeof body;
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

	const blocked = profileLanguageBlock(text, body.profileLang);
	if (blocked) return blocked;

	const heuristic = structureProfileFromText(text, {
		source: {
			kind: 'paste',
			label: body.label?.trim() || (body.source === 'cv' ? 'Pasted CV' : 'Pasted profile')
		},
		trackCvSectionOrder: body.source === 'cv'
	});

	const mappedBlock = mappedProfileLanguageBlock(heuristic, body.profileLang);
	if (mappedBlock) return mappedBlock;

	const provider = body.assist ? providerFromConnection(body.connection) : null;
	if (provider) {
		const { profile, via } = await normalizeProfileWithLlm(heuristic, {
			sourceText: text,
			provider,
			lang: body.lang
		});
		const mappedLang = detectMappedProfileLanguage(profile);
		if (body.profileLang == null || mappedLang === 'unknown' || mappedLang === body.profileLang) {
			return Response.json({ ok: true, profile, via });
		}
	}

	return Response.json({ ok: true, profile: heuristic, via: 'deterministic' });
};
