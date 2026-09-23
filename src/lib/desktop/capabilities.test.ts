import { describe, expect, it } from 'vitest';
import { readDesktopCapabilities } from './capabilities';

describe('readDesktopCapabilities', () => {
	it('detects Tauri globals', () => {
		const caps = readDesktopCapabilities({ __TAURI_INTERNALS__: {} });
		expect(caps.isDesktop).toBe(true);
		expect(caps.cliAllowed).toBe(true);
	});

	it('is off in plain browser globals', () => {
		const caps = readDesktopCapabilities({});
		expect(caps.isDesktop).toBe(false);
		expect(caps.cliAllowed).toBe(false);
	});
});
