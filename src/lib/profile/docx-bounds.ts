import JSZip from 'jszip';
import {
	checkDocumentBytes,
	DOCX_ENTRY_LIMIT,
	DOCX_EXPANDED_BYTE_LIMIT,
	DOCX_PART_BYTE_LIMIT,
	DocumentImportError
} from './document-limits';

/**
 * Mammoth already uses JSZip. Inspect the same immutable archive with the same
 * parser first; count actual decompressed bytes rather than trusting metadata.
 * No archive entry is written to the filesystem.
 */
export async function checkDocxArchive(bytes: Uint8Array): Promise<void> {
	checkDocumentBytes(bytes);
	try {
		const zip = await JSZip.loadAsync(bytes, { createFolders: false });
		const entries = Object.values(zip.files);
		if (entries.length > DOCX_ENTRY_LIMIT) throw new DocumentImportError('document_content_limit');
		if (
			!zip.file('[Content_Types].xml') ||
			(!zip.file('word/document.xml') && !zip.file('_rels/.rels'))
		)
			throw new DocumentImportError('invalid_document');
		let total = 0;
		for (const entry of entries) {
			if (entry.dir) continue;
			if (entry.unsafeOriginalName !== undefined && entry.unsafeOriginalName !== entry.name)
				throw new DocumentImportError('invalid_document');
			const stream = entry.nodeStream();
			let part = 0;
			await new Promise<void>((resolve, reject) => {
				let bounded = true;
				stream.on('data', (chunk: Uint8Array) => {
					if (!bounded) return;
					part += chunk.byteLength;
					total += chunk.byteLength;
					if (part > DOCX_PART_BYTE_LIMIT || total > DOCX_EXPANDED_BYTE_LIMIT) {
						bounded = false;
						stream.pause();
						// JSZip uses a legacy Node stream: pausing/destroying stops
						// future chunks, and the error listener remains attached.
						(stream as import('node:stream').Readable).destroy();
						reject(new DocumentImportError('document_content_limit'));
					}
				});
				stream.on('error', reject);
				stream.on('end', resolve);
			});
		}
	} catch (error) {
		if (error instanceof DocumentImportError) throw error;
		throw new DocumentImportError('invalid_document');
	}
}
