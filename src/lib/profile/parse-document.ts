import mammoth from 'mammoth';
import { extractText, getDocumentProxy } from 'unpdf';

export async function extractTextFromPdf(bytes: Uint8Array): Promise<string> {
	const pdf = await getDocumentProxy(bytes);
	const { text } = await extractText(pdf, { mergePages: true });
	if (Array.isArray(text)) return text.join('\n');
	return String(text ?? '');
}

export async function extractTextFromDocx(bytes: Uint8Array): Promise<string> {
	const result = await mammoth.extractRawText({ buffer: Buffer.from(bytes) });
	return result.value ?? '';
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
	throw Object.assign(new Error('Unsupported file type. Use PDF or DOCX.'), {
		code: 'unsupported_type'
	});
}
