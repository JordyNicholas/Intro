import {
	detectMappedProfileLanguage,
	mappedProfileLanguageBlock,
	profileLanguageBlock
} from '$lib/profile/import-language';
import type { RequestHandler } from './$types';
import type { AiConnection } from '$lib/domain/ai-connection';
import { cryptoRandomId } from '$lib/domain/profile';
import { CV_LAYOUT_BYTE_LIMIT, readCvLayout } from '$lib/profile/cv-layout';
import { mapStackedPtRoles, mayHaveStackedPtRoles } from '$lib/profile/cv-stacked-roles';
import { extractTextFromFile } from '$lib/profile/parse-document';
import { structureUploadedProfile } from '$lib/profile/structure-upload';
import { normalizeProfileWithLlm, providerFromConnection } from '$lib/profile/normalize-with-llm';

function parseConnection(raw: FormDataEntryValue | null): AiConnection | null {
	if (typeof raw !== 'string' || !raw.trim()) return null;
	try {
		return JSON.parse(raw) as AiConnection;
	} catch {
		return null;
	}
}

export const POST: RequestHandler = async ({ request }) => {
	const form = await request.formData();
	const file = form.get('file');
	const assist = String(form.get('assist') ?? '') === 'true' || form.get('assist') === '1';
	const source = form.get('source') === 'linkedin' ? 'linkedin' : 'cv';
	const connection = parseConnection(form.get('connection'));
	const lang = form.get('lang') === 'pt' ? 'pt' : 'en';

	if (!(file instanceof File)) {
		return Response.json(
			{ ok: false, code: 'missing_file', message: 'Upload a PDF or DOCX file.' },
			{ status: 400 }
		);
	}

	const bytes = new Uint8Array(await file.arrayBuffer());
	if (bytes.byteLength === 0) {
		return Response.json(
			{ ok: false, code: 'empty_file', message: 'The uploaded file is empty.' },
			{ status: 400 }
		);
	}

	try {
		const { text, kind } = await extractTextFromFile(bytes, file.name);
		if (!text.trim()) {
			return Response.json(
				{
					ok: false,
					code: 'empty_text',
					message: 'Could not extract text from that file. Try another export or paste.'
				},
				{ status: 422 }
			);
		}

		const blocked = profileLanguageBlock(text, form.get('profileLang'));
		if (blocked) return blocked;

		const { profile: heuristic, parser } = structureUploadedProfile(text, {
			filename: file.name,
			kind,
			source
		});

		if (
			source === 'cv' &&
			parser === 'cv' &&
			file.size <= CV_LAYOUT_BYTE_LIMIT &&
			mayHaveStackedPtRoles(text)
		) {
			try {
				// PDF.js can transfer the first input buffer. Read fresh bytes only for this layout.
				const layout = await readCvLayout(new Uint8Array(await file.arrayBuffer()), kind);
				const roles = mapStackedPtRoles(layout);
				if (roles) {
					heuristic.experience = roles.map((role) => ({ id: cryptoRandomId(), ...role }));
					heuristic.needsUserInput = heuristic.needsUserInput.filter((key) => key !== 'experience');
				}
			} catch {
				// Preserve the original deterministic import if the optional read is unavailable.
			}
		}

		const mappedBlock = mappedProfileLanguageBlock(heuristic, form.get('profileLang'));
		if (mappedBlock) return mappedBlock;

		const provider = assist ? providerFromConnection(connection) : null;
		if (provider) {
			const { profile, via } = await normalizeProfileWithLlm(heuristic, {
				sourceText: text,
				provider,
				lang
			});
			const mappedLang = detectMappedProfileLanguage(profile);
			if (
				form.get('profileLang') == null ||
				mappedLang === 'unknown' ||
				mappedLang === form.get('profileLang')
			) {
				return Response.json({ ok: true, profile, textLength: text.length, via, parser });
			}
		}

		return Response.json({
			ok: true,
			profile: heuristic,
			textLength: text.length,
			via: 'deterministic',
			parser
		});
	} catch (error) {
		const code =
			error && typeof error === 'object' && 'code' in error
				? String((error as { code: string }).code)
				: 'parse_failed';
		const message = error instanceof Error ? error.message : 'Failed to parse document.';
		return Response.json({ ok: false, code, message }, { status: 422 });
	}
};
