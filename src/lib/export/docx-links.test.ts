import { Packer } from 'docx';
import JSZip from 'jszip';
import { expect, it } from 'vitest';
import { createCvDocument } from '$lib/cv/export';
import { createLetterDocument } from '$lib/letter/export';

it.each([
	{ name: 'CV', create: createCvDocument },
	{ name: 'letter', create: createLetterDocument }
])('exports visible contact links in the $name DOCX', async ({ create }) => {
	const document = create(
		'<p>Contact alex+intro@example.com (https://example.com/work?a=1&amp;b=2).</p>' +
			'<p>file:///example/cv.pdf https://user:pass@example.com cv.example.com</p>' +
			'<p><a href="https://example.com/hidden">Portfolio</a></p>'
	);
	const archive = await JSZip.loadAsync(await Packer.toBuffer(document));
	const xml = await archive.file('word/document.xml')!.async('string');
	const rels = await archive.file('word/_rels/document.xml.rels')!.async('string');
	const links = xml.match(/<w:hyperlink\b[^>]*>[\s\S]*?<\/w:hyperlink>/g) ?? [];

	expect(links).toHaveLength(2);
	expect(links[0]).toContain('>alex+intro@example.com</w:t>');
	expect(links[1]).toContain('>https://example.com/work?a=1&amp;b=2</w:t>');
	expect(xml).toContain('>).</w:t>');
	expect(xml).toContain(
		'>file:///example/cv.pdf https://user:pass@example.com cv.example.com</w:t>'
	);
	expect(xml).toContain('>Portfolio</w:t>');

	for (const [link, target] of [
		[links[0], 'mailto:alex%2Bintro@example.com'],
		[links[1], 'https://example.com/work?a=1&amp;b=2']
	]) {
		const id = link?.match(/r:id="([^"]+)"/)?.[1];
		const relationship = rels
			.match(/<Relationship\b[^>]*\/>/g)
			?.find((item) => item.includes(`Id="${id}"`));
		expect(relationship).toContain(`Target="${target}"`);
		expect(relationship).toContain('TargetMode="External"');
	}
});
