import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** Guard P1 / P5: application detail must not statically pull TipTap or export adapters. */
describe('application detail bundle budget (source)', () => {
	const source = readFileSync(
		new URL('../../routes/app/applications/[id]/+page.svelte', import.meta.url),
		'utf8'
	);

	it('lazy-imports LetterEditor instead of a static TipTap import', () => {
		expect(source).toMatch(/import\('\$lib\/components\/LetterEditor\.svelte'\)/);
		expect(source).not.toMatch(
			/import\s+LetterEditor\s+from\s+'\$lib\/components\/LetterEditor\.svelte'/
		);
	});

	it('lazy-imports the paper preview instead of the PDF painter', () => {
		expect(source).toMatch(/import\('\$lib\/components\/PaperPreview\.svelte'\)/);
		expect(source).not.toMatch(/from\s+'\$lib\/export\/pdf'/);
	});

	it('lazy-imports letter and CV export modules on demand', () => {
		expect(source).toMatch(/import\('\$lib\/letter\/export'\)/);
		expect(source).toMatch(/import\('\$lib\/cv\/export'\)/);
		expect(source).not.toMatch(/from\s+'\$lib\/letter\/export'/);
		expect(source).not.toMatch(/from\s+'\$lib\/cv\/export'/);
	});
});
