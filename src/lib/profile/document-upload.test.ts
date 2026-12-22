import { afterEach, expect, it, vi } from 'vitest';
import { readDocumentUpload } from './document-upload';
import { DOCUMENT_BYTE_LIMIT, MULTIPART_BYTE_LIMIT } from './document-limits';
import { POST as ingest } from '../../routes/api/profile/ingest-file/+server';
import { POST as infer } from '../../routes/api/templates/infer-from-file/+server';

function multipart(file: File) {
	const form = new FormData();
	form.set('file', file);
	return new Request('http://localhost/fixture', { method: 'POST', body: form });
}

afterEach(() => vi.useRealTimers());

it('reads a normal multipart upload and preserves form fields', async () => {
	const file = new File(['test document'], 'fixture.pdf');
	const result = await readDocumentUpload(multipart(file));
	expect(result.file.name).toBe('fixture.pdf');
	expect(await result.file.text()).toBe('test document');
});

it('rejects a file over the per-document limit', async () => {
	const file = new File([new Uint8Array(DOCUMENT_BYTE_LIMIT + 1)], 'fixture.pdf');
	await expect(readDocumentUpload(multipart(file))).rejects.toMatchObject({
		code: 'document_too_large'
	});
});

it('counts the actual request body; a claimed small length cannot bypass the limit', async () => {
	let cancelled = false;
	const body = new ReadableStream<Uint8Array>({
		start(controller) {
			controller.enqueue(new Uint8Array(MULTIPART_BYTE_LIMIT + 1));
		},
		cancel() {
			cancelled = true;
		}
	});
	const request = new Request('http://localhost/fixture', {
		method: 'POST',
		body,
		duplex: 'half',
		headers: { 'content-type': 'multipart/form-data; boundary=fixture', 'content-length': '5' }
	} as RequestInit);
	await expect(readDocumentUpload(request)).rejects.toMatchObject({ code: 'document_too_large' });
	expect(cancelled).toBe(true);
});

it('cancels a body that does not finish within the upload deadline', async () => {
	vi.useFakeTimers();
	let cancelled = false;
	const body = new ReadableStream<Uint8Array>({
		cancel() {
			cancelled = true;
		}
	});
	const request = new Request('http://localhost/fixture', {
		method: 'POST',
		body,
		duplex: 'half',
		headers: { 'content-type': 'multipart/form-data; boundary=fixture' }
	} as RequestInit);
	const pending = expect(readDocumentUpload(request)).rejects.toMatchObject({
		code: 'document_upload_timeout'
	});
	await vi.advanceTimersByTimeAsync(15_000);
	await pending;
	expect(cancelled).toBe(true);
}, 20_000);

const handlers = [
	(request: Request) => ingest({ request } as Parameters<typeof ingest>[0]),
	(request: Request) => infer({ request } as Parameters<typeof infer>[0])
];

it.each(handlers)(
	'both upload endpoints return structured recovery for malformed or oversized requests',
	async (handler) => {
		const malformed = await handler(
			new Request('http://localhost/fixture', { method: 'POST', body: 'not multipart' })
		);
		expect(malformed.status).toBe(400);
		expect(await malformed.json()).toMatchObject({ ok: false, code: 'invalid_multipart' });
		const oversized = await handler(
			multipart(new File([new Uint8Array(DOCUMENT_BYTE_LIMIT + 1)], 'fixture.pdf'))
		);
		expect(oversized.status).toBe(413);
		expect(await oversized.json()).toMatchObject({ ok: false, code: 'document_too_large' });
	}
);
