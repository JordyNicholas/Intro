#!/usr/bin/env bun
/**
 * One labeled PNG grid of the 144 Linux harness baselines.
 * Usage: bun run test:e2e:visual:sheet
 */
import { readFile, writeFile, unlink } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import {
	CONTACT_SHEET_MANIFEST,
	contactSheetManifest,
	linuxSnapshotNames
} from '../src/lib/harness/contact-sheet.ts';

const root = resolve(import.meta.dirname, '..');
const snapshotDir = resolve(root, 'e2e/harness-visual.spec.ts-snapshots');
const outPath = resolve(root, 'e2e/harness-visual-contact-sheet.png');
const htmlPath = resolve(snapshotDir, '.contact-sheet.html');

const files = linuxSnapshotNames(snapshotDir);

if (files.length !== 144) {
	throw new Error(`expected 144 cell PNGs, got ${files.length}`);
}

const figures = files
	.map((name) => {
		const id = name.replace(/-linux\.png$/, '');
		return `<figure><img alt="${id}" src="./${name}"><figcaption>${id}</figcaption></figure>`;
	})
	.join('');

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Harness visual contact sheet</title>
<style>
  html, body { margin: 0; background: #1b1b1b; color: #f4efe4; font: 11px/1.25 ui-sans-serif, system-ui, sans-serif; }
  h1 { margin: 14px 16px 6px; font-size: 18px; font-weight: 600; }
  .meta { margin: 0 16px 14px; opacity: 0.72; }
  .grid { display: grid; grid-template-columns: repeat(8, minmax(0, 1fr)); gap: 8px; padding: 0 16px 16px; align-items: start; }
  figure { margin: 0; background: #2a2a2a; border: 1px solid #444; padding: 6px; }
  img { display: block; width: 100%; height: auto; object-fit: contain; background: #fff; }
  figcaption { margin-top: 5px; word-break: break-all; }
</style>
</head>
<body>
  <h1>Harness visual baseline — 144 cells</h1>
  <p class="meta">Linux Chromium · Playwright 1.63.0 · threshold 0.1 · maxDiffPixels 64 · maxDiffPixelRatio 0.002</p>
  <div class="grid">${figures}</div>
</body>
</html>
`;

await writeFile(htmlPath, html);
const browser = await chromium.launch();
try {
	const page = await browser.newPage({
		viewport: { width: 1920, height: 1080 },
		deviceScaleFactor: 1,
		reducedMotion: 'reduce'
	});
	await page.goto(`file://${htmlPath}`, { waitUntil: 'load' });
	await page.screenshot({
		path: outPath,
		fullPage: true,
		animations: 'disabled',
		caret: 'hide',
		scale: 'css'
	});
} finally {
	await browser.close();
	await unlink(htmlPath).catch(() => undefined);
}

await writeFile(resolve(root, CONTACT_SHEET_MANIFEST), contactSheetManifest(snapshotDir));
const bytes = (await readFile(outPath)).byteLength;
console.log(`wrote ${outPath} (${bytes} bytes, ${files.length} cells)`);
console.log(`wrote ${CONTACT_SHEET_MANIFEST}`);
