import mammoth from 'mammoth';
import { readBoundedPdfText } from './pdf-text-bounds';
import { checkDocxArchive } from './docx-bounds';
import { DOCUMENT_TEXT_LIMIT, DocumentImportError } from './document-limits';

export async function extractTextFromPdf(bytes: Uint8Array): Promise<string> {
	const pages = await readBoundedPdfText(bytes);
	// Match unpdf's mergePages normalization, preserving page and line boundaries.
	return pages
		.map((items) => items.map((item) => item.str + (item.hasEOL ? '\n' : '')).join(''))
		.join('\n')
		.replace(/[^\S\n]+/g, ' ')
		.replace(/ ?\n ?/g, '\n')
		.replace(/\n{3,}/g, '\n\n');
}

export async function extractTextFromDocx(bytes: Uint8Array): Promise<string> {
	await checkDocxArchive(bytes);
	const result = await mammoth.extractRawText({ buffer: Buffer.from(bytes) });
	const text = result.value ?? '';
	if (text.length > DOCUMENT_TEXT_LIMIT) throw new DocumentImportError('document_content_limit');
	return text;
}

export async function extractTextFromFile(
	bytes: Uint8Array,
	filename: string
): Promise<{ text: string; kind: 'pdf' | 'docx' }> {
	const lower = filename.toLowerCase();
	if (lower.endsWith('.pdf')) {
		return { text: await extractTextFromPdf(bytes), kind: 'pdf' };
	}
	if (lower.endsWith('.docx')) {
		return { text: await extractTextFromDocx(bytes), kind: 'docx' };
	}
	throw new DocumentImportError('unsupported_type');
}
