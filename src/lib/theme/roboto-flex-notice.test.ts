import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(import.meta.dirname, '../../..');

describe('Roboto Flex OFL notice', () => {
	it('registers the OFL-1.1 text in NOTICE and third_party', () => {
		const notice = readFileSync(join(root, 'NOTICE'), 'utf8');
		expect(notice).toContain('Roboto Flex');
		expect(notice).toMatch(/OFL-1\.1|SIL Open Font License, Version 1\.1/);
		expect(notice).toContain('third_party/roboto-flex/OFL.txt');

		const ofl = join(root, 'third_party/roboto-flex/OFL.txt');
		expect(existsSync(ofl)).toBe(true);
		const text = readFileSync(ofl, 'utf8');
		expect(text).toContain('Roboto Flex Project Authors');
		expect(text).toContain('SIL OPEN FONT LICENSE Version 1.1');
	});
});
