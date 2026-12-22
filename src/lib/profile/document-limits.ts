export const DOCUMENT_BYTE_LIMIT = 8 * 1024 * 1024;
export const MULTIPART_BYTE_LIMIT = DOCUMENT_BYTE_LIMIT + 1024 * 1024;
export const DOCUMENT_PAGE_LIMIT = 20;
export const DOCUMENT_TEXT_LIMIT = 250_000;
export const DOCUMENT_ITEM_LIMIT = 100_000;
export const DOCX_ENTRY_LIMIT = 512;
export const DOCX_PART_BYTE_LIMIT = 8 * 1024 * 1024;
export const DOCX_EXPANDED_BYTE_LIMIT = 32 * 1024 * 1024;

export type DocumentImportCode =
	| 'invalid_multipart'
	| 'document_upload_timeout'
	| 'missing_file'
	| 'empty_file'
	| 'unsupported_type'
	| 'document_too_large'
	| 'document_page_limit'
	| 'document_content_limit'
	| 'invalid_document'
	| 'parse_failed';

const messages: Record<DocumentImportCode, string> = {
	invalid_multipart: 'The upload could not be read. Choose a PDF or DOCX file again.',
	document_upload_timeout: 'The upload took too long. Try again or use a smaller export.',
	missing_file: 'Upload a PDF or DOCX file.',
	empty_file: 'The uploaded file is empty.',
	unsupported_type: 'Unsupported file type. Use PDF or DOCX.',
	document_too_large: 'The document is too large to import. Use a file up to 8 MiB.',
	document_page_limit: 'The PDF has more than 20 pages. Upload a shorter export.',
	document_content_limit:
		'The document exceeds the content limits. Use a simpler export or paste the text.',
	invalid_document: 'The file could not be verified as a PDF or DOCX document. Try another export.',
	parse_failed: 'Could not read that document. Try another export or paste the text.'
};

export class DocumentImportError extends Error {
	constructor(public readonly code: DocumentImportCode) {
		super(messages[code]);
	}
}

export function checkDocumentBytes(bytes: Uint8Array) {
	if (!bytes.byteLength) throw new DocumentImportError('empty_file');
	if (bytes.byteLength > DOCUMENT_BYTE_LIMIT) throw new DocumentImportError('document_too_large');
}

/** Keep parser internals and file contents out of API error messages. */
export function documentImportFailure(error: unknown): Response {
	const code = error instanceof DocumentImportError ? error.code : 'parse_failed';
	const status =
		code === 'document_too_large'
			? 413
			: code === 'document_upload_timeout'
				? 408
				: ['invalid_multipart', 'missing_file', 'empty_file'].includes(code)
					? 400
					: 422;
	return Response.json({ ok: false, code, message: messages[code] }, { status });
}
