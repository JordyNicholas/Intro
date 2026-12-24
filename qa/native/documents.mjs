import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import JSZip from 'jszip';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { extractText } from 'unpdf';

const downloadDir = join(process.env.RUNNER_TEMP, 'intro-verified-downloads');
const evidence =
	'Built a TypeScript API for the operations team and reduced the wait from 12 to 4 minutes.';
const markers = { cv: 'Experience reviewed.', letter: 'Application reviewed.' };

async function fixturePdf() {
	const pdf = await PDFDocument.create();
	const font = await pdf.embedFont(StandardFonts.Helvetica);
	const p = pdf.addPage();
	[
		'Ana Example',
		'Platform Engineer | Backend: TypeScript, Node.js, PostgreSQL',
		'ana@example.com | github.com/ana-example',
		'Portland, OR',
		'Summary',
		'Builds reliable APIs for the operations team and maintains them in production.',
		'Experience',
		'Platform Engineer',
		'Blue Workshop | Portland, OR | Jan 2022 - Jan 2025',
		'- ' + evidence,
		'Education',
		'Bachelor of Computer Engineering',
		'Example Technical Institute | Jan 2018 - Jan 2021',
		'Skills',
		'TypeScript, Node.js, PostgreSQL',
		'Languages',
		'English: C1'
	].forEach((line, i) => p.drawText(line, { x: 34, y: 790 - i * 17, size: 10, font }));
	return Buffer.from(await pdf.save());
}

async function verifyFile(file, marker) {
	const bytes = await readFile(file);
	let content;
	if (file.endsWith('.pdf')) {
		const d = await PDFDocument.load(bytes);
		assert.equal(d.getPageCount(), 1);
		assert.deepEqual(d.getPage(0).getSize(), { width: 612, height: 792 });
		({ text: content } = await extractText(new Uint8Array(bytes), { mergePages: true }));
	} else {
		const zip = await JSZip.loadAsync(bytes, { checkCRC32: true });
		const xml = await zip.file('word/document.xml').async('string');
		const size = xml.match(/<w:pgSz\b[^>]*>/)?.[0] ?? '';
		assert.match(size, /w:w="12240"/);
		assert.match(size, /w:h="15840"/);
		content = [...xml.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join(' ');
	}
	const text = content.replace(/\s+/g, ' ');
	for (const required of ['Ana Example', 'Blue Workshop', 'TypeScript', '12 to 4 minutes', marker])
		assert(text.includes(required), 'missing ' + required + ' in ' + file);
	assert(!/Kubernetes/i.test(text));
	console.log(
		'Verified ' +
			file +
			': ' +
			bytes.length +
			' bytes, SHA-256 ' +
			createHash('sha256').update(bytes).digest('hex')
	);
}

if (process.argv[2] === '--fixture') {
	await writeFile(process.argv[3], await fixturePdf());
	process.exit(0);
}
if (process.argv[2] === '--verify') {
	assert.equal((await readdir(downloadDir)).length, 4);
	for (const kind of ['cv', 'letter'])
		for (const fmt of ['pdf', 'docx'])
			await verifyFile(join(downloadDir, kind + '.' + fmt), markers[kind]);
	console.log('Four native installed downloads verified.');
	process.exit(0);
}

throw new Error('Specify --fixture <path> or --verify');
