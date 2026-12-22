import { DOCUMENT_BYTE_LIMIT, MULTIPART_BYTE_LIMIT, DocumentImportError } from './document-limits';

/** Bound the incoming body before the runtime's multipart parser buffers it. */
export async function readDocumentUpload(
	request: Request
): Promise<{ form: FormData; file: File }> {
	const contentType = request.headers.get('content-type') ?? '';
	if (!/^multipart\/form-data\s*;/i.test(contentType))
		throw new DocumentImportError('invalid_multipart');
	const length = request.headers.get('content-length');
	if (length !== null && Number(length) > MULTIPART_BYTE_LIMIT)
		throw new DocumentImportError('document_too_large');
	if (!request.body) throw new DocumentImportError('missing_file');
	const reader = request.body.getReader();
	const deadline = new AbortController();
	const timer = setTimeout(() => deadline.abort(), 15_000);
	const signal = AbortSignal.any([request.signal, deadline.signal]);
	const cancel = () => {
		void reader.cancel().catch(() => undefined);
	};
	signal.addEventListener('abort', cancel, { once: true });
	const parts: Uint8Array[] = [];
	let size = 0;
	let finished = false;
	try {
		while (true) {
			signal.throwIfAborted();
			const { done, value } = await reader.read();
			signal.throwIfAborted();
			if (done) {
				finished = true;
				break;
			}
			size += value.byteLength;
			if (size > MULTIPART_BYTE_LIMIT) throw new DocumentImportError('document_too_large');
			if (value.byteLength) parts.push(value);
			if (parts.length > 65_536) throw new DocumentImportError('document_content_limit');
		}
	} catch (error) {
		if (error instanceof DocumentImportError) throw error;
		if (deadline.signal.aborted) throw new DocumentImportError('document_upload_timeout');
		throw new DocumentImportError('invalid_multipart');
	} finally {
		clearTimeout(timer);
		signal.removeEventListener('abort', cancel);
		if (!finished) cancel();
		reader.releaseLock();
	}
	const data = new Uint8Array(size);
	let offset = 0;
	for (const part of parts) {
		data.set(part, offset);
		offset += part.byteLength;
	}
	let form: FormData;
	try {
		form = await new Response(data, { headers: { 'content-type': contentType } }).formData();
	} catch {
		throw new DocumentImportError('invalid_multipart');
	}
	const file = form.get('file');
	if (!(file instanceof File)) throw new DocumentImportError('missing_file');
	if (!file.size) throw new DocumentImportError('empty_file');
	if (file.size > DOCUMENT_BYTE_LIMIT) throw new DocumentImportError('document_too_large');
	return { form, file };
}
