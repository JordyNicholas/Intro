#!/usr/bin/env bun
/**
 * Run the staged desktop server from a clean directory, never from the checkout.
 * This checks the packaged web resources, not the native shell or installer.
 */
import assert from 'node:assert/strict';
import { cp, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const staged = resolve(import.meta.dir, '../src-tauri/resources/studio');
const root = await mkdtemp(join(tmpdir(), 'intro-studio-smoke-'));
const cwd = join(root, 'studio');
let server;
let timer;
try {
	await cp(staged, cwd, { recursive: true });
	server = Bun.spawn([process.execPath, 'index.js'], {
		cwd,
		env: {
			PATH: process.env.PATH,
			SystemRoot: process.env.SystemRoot,
			HOST: '127.0.0.1',
			PORT: '0',
			INTRO_DESKTOP: '1'
		},
		stdout: 'pipe',
		stderr: 'inherit'
	});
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
	const setup = await fetch(`${origin}/setup/ai`, { signal: AbortSignal.timeout(10_000) });
	assert.equal(setup.status, 200, 'The staged studio must render setup, not only bind a port.');
	assert.match(await setup.text(), /<html\b/i);

	const response = await fetch(`${origin}/api/job/ingest`, {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({
			text: 'Job title: Platform Engineer\nRequirements\nMaintain reliable Go services.',
			assist: false
		}),
		signal: AbortSignal.timeout(10_000)
	});
	assert.equal(response.status, 200);
	const result = await response.json();
	assert.equal(result.ok, true);
	assert.equal(result.job.jobTitle, 'Platform Engineer');
	assert.equal(result.outcome.source, 'paste');
	assert.equal(result.outcome.assistance, 'off');
	console.log('Staged desktop studio: setup and Manual job intake passed.');
} finally {
	clearTimeout(timer);
	if (server) {
		server.kill('SIGKILL');
		await server.exited;
	}
	await rm(root, { recursive: true, force: true });
}
