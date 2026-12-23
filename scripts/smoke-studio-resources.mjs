#!/usr/bin/env bun
/**
 * Run the staged desktop server from a clean directory, never from the checkout.
 * This checks the packaged web resources, not the native shell or installer.
 */
import assert from 'node:assert/strict';
import { createHmac, randomBytes } from 'node:crypto';
import { request } from 'node:http';
import { chmod, cp, mkdtemp, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createServer } from 'node:net';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { Document, Packer, Paragraph } from 'docx';

const staged = resolve(import.meta.dir, '../src-tauri/resources/studio');
const root = await mkdtemp(join(tmpdir(), 'intro-studio-smoke-'));
const cwd = join(root, 'studio');
const databasePath = join(root, 'App Data # café', 'data', 'intro.db');

async function withStudio(run) {
	let timer;
	// The native launcher supplies an explicit loopback ORIGIN. Reserve an
	// ephemeral port so multipart CSRF checks exercise that same expectation.
	const reservation = createServer();
	await new Promise((ok, fail) => {
		reservation.once('error', fail);
		reservation.listen(0, '127.0.0.1', ok);
	});
	const port = reservation.address().port;
	await new Promise((ok, fail) => reservation.close((error) => (error ? fail(error) : ok())));
	const configuredOrigin = `http://127.0.0.1:${port}`;
	const secret = randomBytes(32).toString('hex');
	const server = Bun.spawn([process.execPath, 'index.js'], {
		cwd,
		env: {
			PATH: process.env.PATH,
			SystemRoot: process.env.SystemRoot,
			HOST: '127.0.0.1',
			PORT: String(port),
			ORIGIN: configuredOrigin,
			INTRO_DESKTOP: '1',
			BODY_SIZE_LIMIT: '33554432',
			INTRO_STUDIO_SESSION: secret,
			INTRO_DATABASE_URL: pathToFileURL(databasePath).href
		},
		stdin: 'pipe',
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
		assert.equal(origin, configuredOrigin);
		const challenge = randomBytes(32).toString('hex');
		const proof = await fetch(`${origin}/api/studio/health?challenge=${challenge}`, {
			signal: deadline()
		});
		assert.equal(proof.status, 204);
		assert.equal(
			proof.headers.get('x-intro-studio-proof'),
			createHmac('sha256', secret).update(challenge).digest('hex')
		);
		assert.equal(proof.headers.get('cache-control'), 'no-store');
		assert.equal(
			(await fetch(`${origin}/api/studio/health?challenge=invalid`, { signal: deadline() })).status,
			404
		);
		for (const headers of [
			{ Origin: 'https://foreign.example' },
			{ 'Sec-Fetch-Site': 'same-site' }
		]) {
			assert.equal(
				(
					await fetch(`${origin}/api/studio/health?challenge=${challenge}`, {
						headers,
						signal: deadline()
					})
				).status,
				403
			);
		}
		// Set Host via the raw HTTP client (fetch can rewrite this header).
		const foreignHost = await new Promise((resolve, reject) => {
			const req = request(
				`${origin}/api/studio/health?challenge=${challenge}`,
				{ headers: { Host: 'foreign.example' } },
				(response) => {
					response.resume();
					resolve(response.statusCode);
				}
			);
			req.on('error', reject);
			req.end();
		});
		assert.equal(foreignHost, 403);
		const navigation = await fetch(origin, {
			headers: {
				'Sec-Fetch-Site': 'cross-site',
				'Sec-Fetch-Mode': 'navigate',
				'Sec-Fetch-Dest': 'document'
			},
			signal: deadline()
		});
		assert.equal(navigation.status, 200);
		await run(origin);
		// Closing the parent pipe is the normal and crash-recovery lifetime signal.
		server.stdin.end();
		let shutdownTimer;
		try {
			const exit = await Promise.race([
				server.exited,
				new Promise((_, reject) => {
					shutdownTimer = setTimeout(
						() => reject(new Error('Owned Studio did not exit after parent pipe closed.')),
						5000
					);
				})
			]);
			assert.equal(exit, 0);
		} finally {
			clearTimeout(shutdownTimer);
		}
	} finally {
		clearTimeout(timer);
		if (server.exitCode === null) server.kill('SIGKILL');
		await server.exited;
	}
}

const deviceId = 'synthetic-staged-restart';
const prefs = { preferredCvTemplateId: 'harvard' };
const connectionPublic = {
	kind: 'api',
	provider: 'openai',
	model: 'fixture-model',
	status: 'ready',
	secretRef: 'session'
};
const deadline = () => AbortSignal.timeout(10_000);
const applications = Array.from({ length: 32 }, (_, i) => ({
	id: 'fixture-' + i,
	createdAt: '2026-01-01',
	updatedAt: '2026-01-01',
	label: 'Platform Engineer',
	job: {
		jobTitle: 'Platform Engineer',
		companyName: 'Example Studio',
		source: 'paste',
		rawText: 'Maintain reliable services.',
		keywords: ['Go']
	},
	companyFacts: [],
	outputs: ['cv'],
	status: 'generated',
	cvHtml: '<p>' + 'Synthetic role evidence. '.repeat(1000) + '</p>'
}));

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
		// Verify that the staged runtime can parse real in-memory fixtures,
		// not merely start a listening socket.
		const sample = await PDFDocument.create();
		const font = await sample.embedFont(StandardFonts.Helvetica);
		const page = sample.addPage();
		[
			'Alex Example',
			'Experience',
			'Platform Engineer',
			'Example Studio | Jan 2020 - Jan 2024',
			'Built reliable Go services.'
		].forEach((text, i) => page.drawText(text, { font, x: 40, y: 780 - i * 20 }));
		const upload = async (route, filename, bytes) => {
			const form = new FormData();
			form.set('file', new File([bytes], filename));
			form.set('lang', 'en');
			return fetch(`${origin}${route}`, {
				method: 'POST',
				headers: { Origin: origin },
				body: form,
				signal: deadline()
			});
		};
		await sample.attach(randomBytes(700_000), 'fixture.bin');
		const profileBytes = await sample.save({ useObjectStreams: false });
		assert(profileBytes.byteLength > 512 * 1024);
		const profileUpload = await upload('/api/profile/ingest-file', 'fixture.pdf', profileBytes);
		assert.equal(profileUpload.status, 200, 'The staged runtime must import a PDF.');
		const profile = await profileUpload.json();
		assert.equal(profile.ok, true);
		assert.equal(profile.profile.identity.fullName, 'Alex Example');
		const model = await Packer.toBuffer(
			new Document({
				sections: [
					{
						children: [
							'SKILLS',
							'Go',
							'EXPERIENCE',
							'Built reliable services',
							'EDUCATION',
							'Example College'
						].map((text) => new Paragraph(text))
					}
				]
			})
		);
		const modelUpload = await upload('/api/templates/infer-from-file', 'fixture.docx', model);
		assert.equal(modelUpload.status, 200, 'The staged runtime must import a DOCX model.');
		assert.equal((await modelUpload.json()).ok, true);
		const long = await PDFDocument.create();
		for (let i = 0; i < 21; i++) long.addPage();
		const longUpload = await upload('/api/profile/ingest-file', 'long.pdf', await long.save());
		assert.equal(longUpload.status, 422);
		assert.equal((await longUpload.json()).code, 'document_page_limit');
		const saved = await fetch(`${origin}/api/sync`, {
			method: 'PUT',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({
				deviceId,
				applications,
				prefs,
				connectionPublic: { ...connectionPublic, extraCredential: 'fixture-only-not-for-storage' }
			}),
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
		assert.deepEqual(result.applications, applications);
		assert.equal(restored.headers.get('cache-control'), 'no-store');
		const foreign = await fetch(`${origin}/api/sync?deviceId=${deviceId}`, {
			headers: { 'X-Forwarded-For': '127.0.0.1' },
			signal: deadline()
		});
		assert.equal(foreign.status, 403);
		assert.deepEqual(result.connectionPublic, connectionPublic);
	});
	assert((await stat(databasePath)).isFile());
	await assert.rejects(stat(join(cwd, 'data')), { code: 'ENOENT' });
	console.log(
		'Staged desktop studio: ownership proof, origin boundaries, parent-pipe shutdown, setup, bounded document intake, Manual job intake and restart persistence passed.'
	);
} finally {
	if (process.platform !== 'win32') await chmod(cwd, 0o755).catch(() => {});
	await rm(root, { recursive: true, force: true });
}
