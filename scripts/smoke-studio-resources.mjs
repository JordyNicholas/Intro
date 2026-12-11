#!/usr/bin/env bun
/**
 * Run the staged desktop server from a clean directory, never from the checkout.
 * This checks the packaged web resources, not the native shell or installer.
 */
import assert from 'node:assert/strict';
import { chmod, cp, mkdtemp, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const staged = resolve(import.meta.dir, '../src-tauri/resources/studio');
const root = await mkdtemp(join(tmpdir(), 'intro-studio-smoke-'));
const cwd = join(root, 'studio');
const databasePath = join(root, 'App Data # café', 'data', 'intro.db');

async function withStudio(run) {
	let timer;
	const server = Bun.spawn([process.execPath, 'index.js'], {
		cwd,
		env: {
			PATH: process.env.PATH,
			SystemRoot: process.env.SystemRoot,
			HOST: '127.0.0.1',
			PORT: '0',
			INTRO_DESKTOP: '1',
			INTRO_DATABASE_URL: pathToFileURL(databasePath).href
		},
		stdout: 'pipe',
		stderr: 'inherit'
	});
	try {
		const stdout = server.stdout;
		const listening = async () => {
			const decoder = new TextDecoder();
			let output = '';
			for await (const chunk of stdout) {
				output += decoder.decode(chunk, { stream: true });
				const url = /^Listening on (http:\/\/127\.0\.0\.1:\d+)\s*$/m.exec(output)?.[1];
				if (url) return url;
			}
			throw new Error(`Staged studio stopped before listening: ${output.trim()}`);
		};
		const origin = await Promise.race([
			listening(),
			new Promise((_, reject) => {
				timer = setTimeout(() => reject(new Error('Staged studio startup timed out.')), 10_000);
			})
		]);
		await run(origin);
	} finally {
		clearTimeout(timer);
		server.kill('SIGKILL');
		await server.exited;
	}
}

const deviceId = 'synthetic-staged-restart';
const prefs = { preferredCvTemplateId: 'harvard' };
const deadline = () => AbortSignal.timeout(10_000);

try {
	await cp(staged, cwd, { recursive: true });
	if (process.platform !== 'win32') await chmod(cwd, 0o555);
	await withStudio(async (origin) => {
		const setup = await fetch(`${origin}/setup/ai`, { signal: deadline() });
		assert.equal(setup.status, 200, 'The staged studio must render setup, not only bind a port.');
		assert.match(await setup.text(), /<html\b/i);

		const response = await fetch(`${origin}/api/job/ingest`, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({
				text: 'Job title: Platform Engineer\nRequirements\nMaintain reliable Go services.',
				assist: false
			}),
			signal: deadline()
		});
		assert.equal(response.status, 200);
		const result = await response.json();
		assert.equal(result.ok, true);
		assert.equal(result.job.jobTitle, 'Platform Engineer');
		assert.equal(result.outcome.source, 'paste');
		assert.equal(result.outcome.assistance, 'off');
		const saved = await fetch(`${origin}/api/sync`, {
			method: 'PUT',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ deviceId, prefs }),
			signal: deadline()
		});
		assert.equal(saved.status, 200);
		assert.deepEqual(await saved.json(), { ok: true });
	});
	await withStudio(async (origin) => {
		const restored = await fetch(`${origin}/api/sync?deviceId=${deviceId}`, { signal: deadline() });
		assert.equal(restored.status, 200);
		const result = await restored.json();
		assert.equal(result.ok, true);
		assert.deepEqual(result.prefs, prefs);
	});
	assert((await stat(databasePath)).isFile());
	await assert.rejects(stat(join(cwd, 'data')), { code: 'ENOENT' });
	console.log('Staged desktop studio: setup, Manual job intake and restart persistence passed.');
} finally {
	if (process.platform !== 'win32') await chmod(cwd, 0o755).catch(() => {});
	await rm(root, { recursive: true, force: true });
}
