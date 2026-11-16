import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { focusAfterNoticeDismiss } from './notice-focus';

const root = resolve(import.meta.dirname, '../../..');

function read(path: string): string {
	return readFileSync(resolve(root, path), 'utf8');
}

type FakeEl = {
	tagName: string;
	attrs: Record<string, string>;
	focused: boolean;
	blurHandler: (() => void) | null;
	hasAttribute(name: string): boolean;
	removeAttribute(name: string): void;
	addEventListener(type: string, cb: () => void, opts?: { once?: boolean }): void;
	focus(): void;
	blur(): void;
	tabIndex: number;
};

function fakeEl(tag: string, attrs: Record<string, string> = {}): FakeEl {
	const node: FakeEl = {
		tagName: tag.toUpperCase(),
		attrs: { ...attrs },
		focused: false,
		blurHandler: null,
		hasAttribute(name) {
			return Object.prototype.hasOwnProperty.call(this.attrs, name);
		},
		removeAttribute(name) {
			delete this.attrs[name];
		},
		addEventListener(type, cb) {
			if (type === 'blur') this.blurHandler = cb;
		},
		focus() {
			this.focused = true;
		},
		blur() {
			this.focused = false;
			this.blurHandler?.();
			this.blurHandler = null;
		},
		get tabIndex() {
			return Number(this.attrs.tabindex ?? 0);
		},
		set tabIndex(value: number) {
			this.attrs.tabindex = String(value);
		}
	};
	return node;
}

describe('focusAfterNoticeDismiss', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it('prefers [data-notice-focus] over the page-top h1', () => {
		const top = fakeEl('h1');
		const nearby = fakeEl('h1', { 'data-notice-focus': '' });
		vi.stubGlobal('document', {
			querySelector(sel: string) {
				if (sel === '.notice .notice__dismiss') return null;
				if (sel === '[data-notice-focus]') return nearby;
				if (sel === 'h1, h2, h3') return top;
				if (sel === 'main') return fakeEl('main', { tabindex: '-1' });
				return null;
			}
		});
		focusAfterNoticeDismiss();
		expect(nearby.focused).toBe(true);
		expect(top.focused).toBe(false);
		expect(nearby.attrs.tabindex).toBe('-1');
	});

	it('removes a tabindex it added once the heading blurs', () => {
		const heading = fakeEl('h1', { 'data-notice-focus': '' });
		vi.stubGlobal('document', {
			querySelector(sel: string) {
				if (sel === '[data-notice-focus]') return heading;
				return null;
			}
		});
		focusAfterNoticeDismiss();
		expect(heading.attrs.tabindex).toBe('-1');
		heading.blur();
		expect(heading.hasAttribute('tabindex')).toBe(false);
	});

	it('leaves an existing tabindex=-1 in place after blur', () => {
		const main = fakeEl('main', { tabindex: '-1' });
		vi.stubGlobal('document', {
			querySelector(sel: string) {
				if (sel === 'main') return main;
				return null;
			}
		});
		focusAfterNoticeDismiss();
		expect(main.focused).toBe(true);
		main.blur();
		expect(main.attrs.tabindex).toBe('-1');
	});
});

describe('notice-focus targets', () => {
	it('marks the nearby studio headings, not a chrome title', () => {
		const files = [
			'src/routes/app/+page.svelte',
			'src/routes/app/profile/+page.svelte',
			'src/routes/app/templates/+page.svelte',
			'src/routes/app/applications/[id]/+page.svelte',
			'src/routes/setup/ai/+page.svelte',
			'src/lib/components/ApplicationWizard.svelte'
		];
		for (const path of files) {
			expect(read(path), path).toContain('data-notice-focus');
		}
		expect(read('src/routes/+layout.svelte')).not.toContain('data-notice-focus');
		expect(read('src/lib/ux/notice-focus.ts')).toContain("el.removeAttribute('tabindex')");
	});
});
