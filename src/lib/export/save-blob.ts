/** Client-only file download helper — avoid SSR import of file-saver CJS. */
export async function saveBlob(blob: Blob, filename: string): Promise<void> {
	const { saveAs } = await import('file-saver');
	saveAs(blob, filename);
}
