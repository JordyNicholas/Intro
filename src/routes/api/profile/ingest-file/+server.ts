import {
	detectMappedProfileLanguage,
	mappedProfileLanguageBlock,
	profileLanguageBlock
} from '$lib/profile/import-language';
import type { RequestHandler } from './$types';
import type { AiConnection } from '$lib/domain/ai-connection';
import { cryptoRandomId } from '$lib/domain/profile';
import {
	bindDatedRoleOrigin,
	documentRevision,
	attachDatedRoleOrigins
} from '$lib/profile/document-origin';
import { CV_LAYOUT_BYTE_LIMIT, readCvLayout } from '$lib/profile/cv-layout';
import {
	mapCompleteDatedEmployerRoles,
	mayHaveDatedEmployerRoles,
	shouldRecoverDatedEmployerRoles
} from '$lib/profile/cv-layout-roles';
import { mapStackedPtRoles, mayHaveStackedPtRoles } from '$lib/profile/cv-stacked-roles';
import { extractTextFromFile } from '$lib/profile/parse-document';
import { readDocumentUpload } from '$lib/profile/document-upload';
import { documentImportFailure } from '$lib/profile/document-limits';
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
	try {
		const { form, file } = await readDocumentUpload(request);
		const assist = String(form.get('assist') ?? '') === 'true' || form.get('assist') === '1';
		const source = form.get('source') === 'linkedin' ? 'linkedin' : 'cv';
		const connection = parseConnection(form.get('connection'));
		const lang = form.get('lang') === 'pt' ? 'pt' : 'en';
		const bytes = new Uint8Array(await file.arrayBuffer());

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
			(mayHaveStackedPtRoles(text) || mayHaveDatedEmployerRoles(text))
		) {
			try {
				// PDF.js can transfer the first input buffer. Read fresh bytes only for this layout.
				const layoutBytes = await file.arrayBuffer();
				// Hash before PDF.js can transfer the buffer. Never retain the file bytes.
				const revision = await documentRevision(layoutBytes);
				const layout = await readCvLayout(new Uint8Array(layoutBytes), kind);
				const dated = mapCompleteDatedEmployerRoles(layout, text);
				const roles =
					dated && shouldRecoverDatedEmployerRoles(heuristic.experience, dated)
						? await Promise.all(
								dated.map(async ({ source, ...fields }) => {
									const role = { id: cryptoRandomId(), ...fields };
									const documentOrigin = await bindDatedRoleOrigin(
										role,
										{ ...fields, source },
										kind,
										revision
									);
									return { ...role, ...(documentOrigin ? { documentOrigin } : {}) };
								})
							)
						: mayHaveStackedPtRoles(text)
							? mapStackedPtRoles(layout)?.map((role) => ({ id: cryptoRandomId(), ...role }))
							: undefined;
				if (roles) {
					heuristic.experience = roles;
					heuristic.needsUserInput = heuristic.needsUserInput.filter((key) => key !== 'experience');
				} else if (dated) {
					// A correct legacy mapping need not be replaced to keep anchors.
					// Attach only exact one-to-one field matches, preserving its ID and values.
					heuristic.experience = await attachDatedRoleOrigins(
						heuristic.experience,
						dated,
						kind,
						revision
					);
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
		return documentImportFailure(error);
	}
};
