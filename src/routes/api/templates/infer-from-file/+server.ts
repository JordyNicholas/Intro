import type { RequestHandler } from './$types';
import { extractTextFromFile } from '$lib/profile/parse-document';
import { inferTemplateSchemaFromText } from '$lib/cv/infer-template-schema';

export const POST: RequestHandler = async ({ request }) => {
	const form = await request.formData();
	const file = form.get('file');

	if (!(file instanceof File)) {
		return Response.json(
			{ ok: false, code: 'missing_file', message: 'Upload a PDF or DOCX CV to infer a model.' },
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
		const { text } = await extractTextFromFile(bytes, file.name);
		if (!text.trim()) {
			return Response.json(
				{
					ok: false,
					code: 'empty_text',
					message: 'Could not extract text from that file. Try another export.'
				},
				{ status: 422 }
			);
		}

		const inferred = inferTemplateSchemaFromText(text, { filename: file.name });
		return Response.json({
			ok: true,
			inferred,
			textLength: text.length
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
