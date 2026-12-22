import type { RequestHandler } from './$types';
import { extractTextFromFile } from '$lib/profile/parse-document';
import { readDocumentUpload } from '$lib/profile/document-upload';
import { documentImportFailure } from '$lib/profile/document-limits';
import { inferTemplateSchemaFromText } from '$lib/cv/infer-template-schema';

export const POST: RequestHandler = async ({ request }) => {
	try {
		const { file } = await readDocumentUpload(request);
		const bytes = new Uint8Array(await file.arrayBuffer());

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
		return documentImportFailure(error);
	}
};
