import mammoth from 'mammoth';
import type { StructuredTextItem } from 'unpdf';
import { readBoundedPdfText } from './pdf-text-bounds';
import { checkDocxArchive } from './docx-bounds';
import {
	checkDocumentBytes,
	DOCUMENT_BYTE_LIMIT,
	DOCUMENT_TEXT_LIMIT,
	DOCUMENT_ITEM_LIMIT,
	DocumentImportError
} from './document-limits';

export type CvLayoutLine = {
	id: string;
	text: string;
	kind: 'text' | 'heading' | 'list';
	/** DOCX paragraph container, or PDF page and coordinates in PDF points. */
	container: string;
	page?: number;
	x?: number;
	y?: number;
	right?: number;
	/** Coarse OCR blocks are evidence to review, not trustworthy lines for mapping. */
	precision: 'line' | 'block';
};

export type CvLayout = {
	kind: 'pdf' | 'docx';
	lines: CvLayoutLine[];
	emptyPages: number[];
};

function clean(text: string) {
	return text.replace(/\s+/g, ' ').trim();
}

function pdfLines(items: readonly StructuredTextItem[], page: number): CvLayoutLine[] {
	const lines: CvLayoutLine[] = [];
	let start: StructuredTextItem | undefined;
	let joined = '';
	let right = 0;
	const flush = () => {
		const text = clean(joined);
		if (start && text) {
			lines.push({
				id: `p${page}:l${lines.length + 1}`,
				container: `p${page}`,
				page,
				x: start.x,
				y: start.y,
				right,
				text,
				kind: /^[-•*·–—]\s+/.test(text) ? 'list' : 'text',
				precision: 'line'
			});
		}
		start = undefined;
		joined = '';
	};
	for (const item of items) {
		if (item.dir !== 'ltr' || ![item.x, item.y, item.width].every(Number.isFinite)) {
			flush();
			continue;
		}
		if (!item.str.trim()) {
			if (start) joined += item.str;
			if (item.hasEOL) flush();
			continue;
		}
		const gap = start ? item.x - right : 0;
		if (start && (Math.abs(item.y - start.y) > 2.5 || gap > 20 || gap < -5)) flush();
		if (!start) start = item;
		else if (gap > 1.5 && !joined.endsWith(' ') && !item.str.startsWith(' ')) joined += ' ';
		joined += item.str;
		right = item.x + item.width;
		if (item.hasEOL) flush();
	}
	flush();
	return lines;
}

type DocxNode = {
	type?: string;
	value?: string;
	styleId?: string;
	styleName?: string;
	numbering?: unknown;
	children?: DocxNode[];
};

function paragraphText(node: DocxNode): string {
	if (node.type === 'text') return node.value ?? '';
	if (node.type === 'tab') return '\t';
	if (node.type === 'break') return '\n';
	return (node.children ?? []).map(paragraphText).join('');
}

function docxLines(document: DocxNode): CvLayoutLine[] {
	const lines: CvLayoutLine[] = [];
	let cells = 0;
	const visit = (node: DocxNode, container: string) => {
		if (node.type === 'tableCell') container = `cell:${++cells}`;
		if (node.type === 'paragraph') {
			const style = node.styleId ?? node.styleName ?? '';
			for (const part of paragraphText(node).split('\n')) {
				const text = clean(part);
				if (!text) continue;
				lines.push({
					id: `d:l${lines.length + 1}`,
					container,
					text,
					kind: /^heading\s*\d+$/i.test(style)
						? 'heading'
						: node.numbering || /^[-•*·–—]\s+/.test(text)
							? 'list'
							: 'text',
					precision: 'line'
				});
			}
			return;
		}
		for (const child of node.children ?? []) visit(child, container);
	};
	visit(document, 'body');
	return lines;
}

export const CV_LAYOUT_BYTE_LIMIT = DOCUMENT_BYTE_LIMIT;

/** Structural read of local file bytes, with conservative input and page limits. */
export async function readCvLayout(bytes: Uint8Array, kind: CvLayout['kind']): Promise<CvLayout> {
	checkDocumentBytes(bytes);
	if (kind === 'docx') {
		await checkDocxArchive(bytes);
		let lines: CvLayoutLine[] = [];
		await mammoth.convertToHtml(
			{ buffer: Buffer.from(bytes) },
			{
				externalFileAccess: false,
				includeEmbeddedStyleMap: false,
				transformDocument(document: DocxNode) {
					lines = docxLines(document);
					if (
						lines.length > DOCUMENT_ITEM_LIMIT ||
						lines.reduce((size, line) => size + line.text.length, 0) > DOCUMENT_TEXT_LIMIT
					)
						throw new DocumentImportError('document_content_limit');
					// No HTML or embedded images are needed after capturing the paragraph structure.
					return { ...document, children: [] };
				}
			}
		);
		return { kind, lines, emptyPages: [] };
	}
	const items = await readBoundedPdfText(bytes);
	const pages = items.map((pageItems, i) => pdfLines(pageItems, i + 1));
	// Don't OCR a readable page. Non-Latin text remains readable even when this mapper abstains.
	const emptyPages = pages.flatMap((lines, index) =>
		items[index]?.some(({ str }) => /\p{L}/u.test(str)) || lines.some(({ text }) => /\d/.test(text))
			? []
			: [index + 1]
	);
	return { kind, lines: pages.flat(), emptyPages };
}

export type CvRecoveryCandidate = {
	page: number;
	origin: 'docling';
	/** Each reference is scoped to this recovery result; never used as a stable role ID. */
	blocks: {
		id: string;
		text: string;
		/** Geometry on the original page named above, not the temporary PDF page number. */
		boxes?: { l: number; t: number; r: number; b: number; coord_origin: string }[];
	}[];
};

/** Retain originals. Recovery stays separate and requires review, even for a blank page. */
export function attachCvRecovery(layout: CvLayout, candidates: readonly CvRecoveryCandidate[]) {
	const selected = new Set(layout.emptyPages);
	const seen = new Set<number>();
	const review: CvRecoveryCandidate[] = [];
	for (const candidate of candidates) {
		if (layout.kind !== 'pdf' || !selected.has(candidate.page) || seen.has(candidate.page))
			continue;
		const blocks = candidate.blocks.filter(({ id, text }) => id.trim() && text.trim());
		if (!blocks.length) continue;
		seen.add(candidate.page);
		review.push({ ...candidate, blocks });
	}
	return { layout, review, stillMissing: layout.emptyPages.filter((page) => !seen.has(page)) };
}
