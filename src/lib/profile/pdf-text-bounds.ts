import { getDocumentProxy, type StructuredTextItem } from 'unpdf';
import {
	checkDocumentBytes,
	DOCUMENT_ITEM_LIMIT,
	DOCUMENT_PAGE_LIMIT,
	DOCUMENT_TEXT_LIMIT,
	DocumentImportError
} from './document-limits';

type TextChunk = {
	items: {
		str?: string;
		transform: number[];
		width: number;
		height: number;
		fontName: string;
		dir: string;
		hasEOL: boolean;
	}[];
	styles: Record<string, { fontFamily?: string }>;
};

/** Read pages in sequence and count text as it is emitted, preserving the unpdf item contract. */
export async function readBoundedPdfText(bytes: Uint8Array): Promise<StructuredTextItem[][]> {
	checkDocumentBytes(bytes);
	const pdf = await getDocumentProxy(bytes);
	let chars = 0;
	let items = 0;
	try {
		if (pdf.numPages > DOCUMENT_PAGE_LIMIT) throw new DocumentImportError('document_page_limit');
		const pages: StructuredTextItem[][] = [];
		for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
			const page = await pdf.getPage(pageNumber);
			const reader = page.streamTextContent().getReader();
			const styles: TextChunk['styles'] = Object.create(null);
			const pageItems: StructuredTextItem[] = [];
			let finished = false;
			try {
				while (true) {
					const { done, value } = await reader.read();
					if (done) {
						finished = true;
						break;
					}
					const chunk = value as TextChunk;
					Object.assign(styles, chunk.styles);
					for (const item of chunk.items) {
						if (typeof item.str !== 'string') continue;
						chars += item.str.length + (item.hasEOL ? 1 : 0);
						items++;
						if (chars > DOCUMENT_TEXT_LIMIT || items > DOCUMENT_ITEM_LIMIT)
							throw new DocumentImportError('document_content_limit');
						const [, , c, d, x, y] = item.transform;
						pageItems.push({
							str: item.str,
							x: x!,
							y: y!,
							width: item.width,
							height: item.height,
							fontSize: Math.hypot(c!, d!),
							fontFamily: styles[item.fontName]?.fontFamily ?? '',
							dir: item.dir,
							hasEOL: item.hasEOL
						});
					}
				}
			} finally {
				if (!finished) await reader.cancel().catch(() => undefined);
				reader.releaseLock();
				page.cleanup();
			}
			pages.push(pageItems);
		}
		return pages;
	} finally {
		await pdf.loadingTask.destroy();
	}
}
