import type { RequestHandler } from './$types';
import type { AiConnection } from '$lib/domain/ai-connection';
import { extractTextFromFile } from '$lib/profile/parse-document';
import { structureProfileFromText } from '$lib/profile/structure';
import {
	normalizeProfileWithLlm,
	providerFromConnection
} from '$lib/profile/normalize-with-llm';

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

		const heuristic = structureProfileFromText(text, {
			source: { kind, label: file.name }
		});

		const provider = assist ? providerFromConnection(connection) : null;
		if (provider) {
			const { profile, via } = await normalizeProfileWithLlm(heuristic, {
				sourceText: text,
				provider,
				lang
			});
			return Response.json({ ok: true, profile, textLength: text.length, via });
		}

		return Response.json({
			ok: true,
			profile: heuristic,
			textLength: text.length,
			via: 'deterministic'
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
