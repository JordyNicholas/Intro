import type { RequestHandler } from './$types';
import { extractTextFromFile } from '$lib/profile/parse-document';
import { structureProfileFromText } from '$lib/profile/structure';

export const POST: RequestHandler = async ({ request }) => {
	const form = await request.formData();
	const file = form.get('file');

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

		const profile = structureProfileFromText(text, {
			source: { kind, label: file.name }
		});

		return Response.json({ ok: true, profile, textLength: text.length });
	} catch (error) {
		const code =
			error && typeof error === 'object' && 'code' in error
				? String((error as { code: string }).code)
				: 'parse_failed';
		const message = error instanceof Error ? error.message : 'Failed to parse document.';
		return Response.json({ ok: false, code, message }, { status: 422 });
	}
};
