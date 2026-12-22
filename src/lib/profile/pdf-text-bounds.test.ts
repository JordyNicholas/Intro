import { expect, it, vi } from 'vitest';
import { getDocumentProxy } from 'unpdf';
import { DOCUMENT_TEXT_LIMIT, DOCUMENT_ITEM_LIMIT } from './document-limits';
import { readBoundedPdfText } from './pdf-text-bounds';

vi.mock('unpdf', () => ({ getDocumentProxy: vi.fn() }));

const item = {
	str: 'a',
	transform: [1, 0, 0, 1, 10, 20],
	width: 10,
	height: 10,
	fontName: 'fixture',
	dir: 'ltr',
	hasEOL: false
};
function fixture(items: unknown[]) {
	const cancel = vi.fn();
	const cleanup = vi.fn();
	const destroy = vi.fn(async () => {});
	const getPage = vi.fn(async () => ({
		cleanup,
		streamTextContent: () =>
			new ReadableStream({
				start(controller) {
					controller.enqueue({ items, styles: {} });
				},
				cancel
			})
	}));
	vi.mocked(getDocumentProxy).mockResolvedValue({
		numPages: 2,
		getPage,
		loadingTask: { destroy }
	} as unknown as Awaited<ReturnType<typeof getDocumentProxy>>);
	return { cancel, cleanup, destroy, getPage };
}

it.each([
	['text', [{ ...item, str: 'x'.repeat(DOCUMENT_TEXT_LIMIT + 1) }]],
	['items', Array.from({ length: DOCUMENT_ITEM_LIMIT + 1 }, () => ({ ...item, str: '' }))]
])(
	'stops the PDF stream at the %s budget and releases the document before a later page',
	async (_kind, items) => {
		const mocks = fixture(items);
		await expect(readBoundedPdfText(new Uint8Array([1]))).rejects.toMatchObject({
			code: 'document_content_limit'
		});
		expect(mocks.cancel).toHaveBeenCalledOnce();
		expect(mocks.cleanup).toHaveBeenCalledOnce();
		expect(mocks.destroy).toHaveBeenCalledOnce();
		expect(mocks.getPage).toHaveBeenCalledOnce();
	}
);
