import type { Page } from '@playwright/test';
import axe from 'axe-core';
import type { AxeResults } from 'axe-core';

/** Inject axe-core into the page and scan the loaded document. No network. */
export async function runAxeOnPage(page: Page): Promise<AxeResults> {
	await page.addScriptTag({ content: axe.source });
	return page.evaluate(async () => {
		const injected = (window as unknown as { axe: { run: () => Promise<AxeResults> } }).axe;
		return injected.run();
	});
}
