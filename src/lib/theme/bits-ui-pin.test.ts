import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(import.meta.dirname, '../../..');

describe('bits-ui pin', () => {
	it('pins 2.19.5 without a caret and records the wizard bundle weight', () => {
		const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8')) as {
			dependencies: Record<string, string>;
		};
		expect(pkg.dependencies['bits-ui']).toBe('2.19.5');

		const stack = readFileSync(resolve(root, 'docs/design/STACK.md'), 'utf8');
		expect(stack).toContain('**2.19.5**');
		expect(stack).toContain('25.65 kB gzip');
		expect(stack).not.toContain('"bits-ui": "^');
	});
});
