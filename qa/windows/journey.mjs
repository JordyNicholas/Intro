import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { chromium, expect } from '@playwright/test';
import JSZip from 'jszip';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { extractText } from 'unpdf';

const tmp = process.env.RUNNER_TEMP;
const home = 'http://127.0.0.1:4317';
const debug = 'http://127.0.0.1:48627';
const install = join(tmp, 'intro-installed');
const bin = join(install, 'intro.exe');
const downloadDir = join(tmp, 'intro-verified-downloads');
const nativeDownloads = join(tmp, 'intro-native-downloads');
const evidence = 'Built a TypeScript API for the operations team and reduced the wait from 12 to 4 minutes.';
const markers = { cv: 'Experience reviewed.', letter: 'Application reviewed.' };
const env = {
	...process.env,
	Path: [join(process.env.SystemRoot, 'System32'), process.env.SystemRoot].join(';'),
	WEBVIEW2_USER_DATA_FOLDER: join(tmp, 'intro-clean-webview'),
	WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: '--remote-debugging-port=48627 --no-first-run',
	TAURI_WEBVIEW_AUTOMATION: 'true'
};
for (const key of Object.keys(env)) if (key !== 'Path' && key.toLowerCase() === 'path') delete env[key];
delete env.INTRO_REPO_ROOT;
let app;
let page;

async function json(url) {
	try {
		const r = await fetch(url, { signal: AbortSignal.timeout(1500) });
		if (r.ok) return r.json();
	} catch {}
}
async function waitFor(fn, message, ms = 45000) {
	const by = Date.now() + ms;
	do {
		const r = await fn();
		if (r) return r;
		await new Promise((resolve) => setTimeout(resolve, 250));
	} while (Date.now() < by);
	throw new Error(message);
}

function powershell(command) {
	return execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', command], { encoding: 'utf8', timeout: 30000 });
}

function listener() {
	return powershell("(Get-NetTCPConnection -State Listen -LocalPort 4317 -ErrorAction SilentlyContinue | ForEach-Object { $_.LocalAddress + ':' + $_.OwningProcess }) -join ','").trim();
}

async function start() {
	assert.equal(listener(), '', 'expected no Studio listener before launch');
	app = spawn(bin, [], { cwd: install, env, stdio: 'ignore', windowsHide: false });
	app.on('error', (e) => console.error(e));
	try {
		const info = await waitFor(() => json(debug + '/json/version'), 'No native WebView2 debugging endpoint');
		console.log('Native WebView2:', info.Browser);
	} catch (err) {
		console.log(powershell("Get-CimInstance Win32_Process -Filter \"Name='msedgewebview2.exe'\" | Select-Object ProcessId,CommandLine | Format-List"));
		throw err;
	}
	const browser = await chromium.connectOverCDP(debug, { downloadsPath: nativeDownloads, timeout: 20000 });
	const context = browser.contexts()[0];
	page = await waitFor(() => context.pages().find((p) => p.url().startsWith(home)), 'Installed WebView did not reach the Studio', 85000);
	await page.bringToFront();
	const host = listener();
	assert.match(host, /^127\.0\.0\.1:\d+$/);
	console.log('Installed GUI PID ' + app.pid + ', Studio ' + host);
	return { browser, page, host };
}

async function stop() {
	if (app?.pid && app.exitCode === null) {
		powershell('$p=Get-Process -Id ' + app.pid + ' -ErrorAction SilentlyContinue; if($p){$null=$p.CloseMainWindow(); if(!$p.WaitForExit(8000)){Stop-Process -Id $p.Id -Force}}');
	}
	const own = listener().match(/^127\.0\.0\.1:(\d+)$/);
	if (own) {
		powershell('$p=Get-Process -Id ' + own[1] + " -ErrorAction SilentlyContinue; if($p){if($p.Path -notlike '*app.intro.desktop*runtime*bun.exe'){throw 'unexpected process'}; Stop-Process -Id $p.Id -Force; $null=$p.WaitForExit(5000)}");
	}
	await waitFor(() => !listener(), 'Studio did not shut down', 12000);
	await waitFor(async () => !(await json(debug + '/json/version')), 'WebView2 did not shut down', 16000);
	app = null;
}

async function fixturePdf() {
	const pdf = await PDFDocument.create();
	const font = await pdf.embedFont(StandardFonts.Helvetica);
	const p = pdf.addPage();
	['Ana Example', 'Platform Engineer | Backend: TypeScript, Node.js, PostgreSQL',
		'ana@example.com | github.com/ana-example', 'Portland, OR', 'Summary',
		'Builds reliable APIs for the operations team and maintains them in production.',
		'Experience', 'Platform Engineer', 'Blue Workshop | Portland, OR | Jan 2022 - Jan 2025',
		'- ' + evidence, 'Education', 'Bachelor of Computer Engineering',
		'Example Technical Institute | Jan 2018 - Jan 2021', 'Skills',
		'TypeScript, Node.js, PostgreSQL', 'Languages', 'English: C1'
	].forEach((line, i) => p.drawText(line, { x: 34, y: 790 - i * 17, size: 10, font }));
	return Buffer.from(await pdf.save());
}

const button = (p, name) => p.getByRole('button', { name, exact: true });

async function activate(p, kind) {
	const pane = p.locator('#' + kind + '-draft-pane');
	if (!(await pane.isVisible())) {
		const chooser = p.getByRole('group', { name: 'Choose a draft' });
		await button(chooser, kind === 'cv' ? 'CV' : 'Cover letter').click();
	}
	await expect(pane.locator('.tiptap')).toBeVisible();
	return pane;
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
	for (const required of ['Ana Example', 'Blue Workshop', 'TypeScript', '12 to 4 minutes', marker]) assert(text.includes(required), 'missing ' + required + ' in ' + file);
	assert(!/Kubernetes/i.test(text));
	console.log('Verified ' + file + ': ' + bytes.length + ' bytes, SHA-256 ' + createHash('sha256').update(bytes).digest('hex'));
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
	console.log('Four native installed Windows downloads verified.');
	process.exit(0);
}

try {
	await mkdir(downloadDir, { recursive: true });
	await mkdir(nativeDownloads, { recursive: true });
	const fresh = await start();
	await page.goto(home + '/setup/ai');
	await page.getByRole('button', { name: /Manual only/i }).click();
	await button(page, 'Enter studio').click();
	await expect(page).toHaveURL(/\/app$/);
	await page.goto(home + '/app/profile');
	const imported = page.waitForResponse('**/api/profile/ingest-file');
	await page.locator('input[type=file]').first().setInputFiles({ name: 'synthetic.pdf', mimeType: 'application/pdf', buffer: await fixturePdf() });
	assert((await imported).ok());
	await expect(page.getByRole('heading', { name: 'Ana Example', exact: true })).toBeVisible();
	const profile = await page.evaluate(() => JSON.parse(localStorage.getItem('intro-profile-v1:en')));
	assert.equal(profile.identity.location, 'Portland, OR');
	assert(profile.experience.some((row) => row.company === 'Blue Workshop' && row.title === 'Platform Engineer' && row.bullets.includes(evidence)));
	console.log('Imported actual synthetic PDF; role, location and achievement verified.');
	await page.goto(home + '/app/applications/new');
	await page.getByRole('textbox', { name: 'Job description (paste fallback)', exact: true }).fill('Job title: Platform Engineer\nCompany: Sample Data Cooperative\nRequirements\nTypeScript\nKubernetes');
	await button(page, 'Next').click();
	await page.getByRole('checkbox', { name: 'CV', exact: true }).check();
	await page.getByRole('checkbox', { name: /^(Cover letter|Letter)$/i }).check();
	await button(page, 'Continue').click();
	await page.getByRole('option', { name: 'Harvard College', exact: true }).click();
	if (await page.getByRole('option', { name: 'Harvard MCS', exact: true }).isVisible()) await page.getByRole('option', { name: 'Harvard MCS', exact: true }).click();
	await button(page, 'English').click();
	await button(page, 'Create application').click();
	await expect(page).toHaveURL(/\/app\/applications\/(?!new)[^/]+/);
	const applicationUrl = page.url();
	assert.equal(await button(page, 'Generate CV').count(), 0);
	const review = button(page, 'Review Fit');
	if (await review.isVisible()) await review.click();
	const fit = button(page, 'Fit');
	if (await fit.isVisible() && await fit.getAttribute('aria-pressed') !== 'true') await fit.click();
	const must = page.locator('section[aria-labelledby="fit-map-mustHave"]');
	const gap = must.locator('[data-requirement-term="Kubernetes"]');
	await expect(gap).toHaveAttribute('data-requirement-status', 'gap');
	await expect(gap.locator('option[value="supported"]')).toHaveCount(0);
	await expect(must.locator('[data-requirement-term="TypeScript"]')).toHaveAttribute('data-requirement-status', 'covered');
	const pending = page.locator('[data-fit-decision="pending"]');
	for (let i = 0; i < 25 && await pending.count(); i++) {
		const row = pending.first();
		const choice = row.getByRole('combobox');
		await choice.selectOption(await choice.locator('option[value="supported"]').count() ? 'supported' : 'gap');
		await button(row, 'Confirm decision').click();
	}
	await expect(pending).toHaveCount(0);
	await button(page, 'Complete Fit review').click();
	console.log('Fit gate passed; TypeScript covered and Kubernetes unsupported.');
	for (const kind of ['cv', 'letter']) {
		await button(page, kind === 'cv' ? 'Generate CV' : 'Generate letter').click();
		const pane = await activate(page, kind);
		await expect(pane.locator('.tiptap')).toContainText('12 to 4 minutes');
		await pane.locator('.tiptap p').last().click();
		await page.keyboard.press('Control+End');
		await page.keyboard.press('Enter');
		await page.keyboard.insertText(markers[kind]);
		await expect(pane.locator('.tiptap')).toContainText(markers[kind]);
		await expect(page.locator('[data-draft-save-state]')).toHaveText('Saved on this device');
	}
	console.log('Both draft edits saved through native editors.');
	await stop();
	const restarted = await start();
	assert.notEqual(restarted.host, fresh.host, 'expected a fresh Studio process');
	await page.goto(applicationUrl);
	const draft = button(page, 'Draft');
	if (await draft.isVisible() && (await draft.getAttribute('aria-pressed')) !== 'true') await draft.click();
	for (const kind of ['cv', 'letter']) {
		const pane = await activate(page, kind);
		await expect(pane.locator('.tiptap')).toContainText(markers[kind]);
		console.log(kind + ' edit restored after full restart.');
		for (const fmt of ['PDF', 'DOCX']) {
			const [item] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), button(pane, fmt).click()]);
			const nativeFile = await item.path();
			assert(nativeFile, 'no file written by WebView');
			const final = join(downloadDir, kind + '.' + fmt.toLowerCase());
			await item.saveAs(final);
			await verifyFile(final, markers[kind]);
		}
	}
	assert.equal((await readdir(downloadDir)).length, 4);
	console.log('PASS: native installed Windows synthetic import → Fit → both edits → restart → four exports.');
} catch (err) {
	console.error(err);
	if (page && !page.isClosed()) console.error('Native URL:', page.url(), '\nVisible app:', (await page.locator('body').innerText().catch(() => '')).slice(0, 6500));
	process.exitCode = 1;
} finally {
	await stop().catch((e) => console.error('Cleanup:', e.message));
}
