import type { RequestHandler } from './$types';
import { spawn } from 'node:child_process';
import { readDesktopCapabilities } from '$lib/desktop/capabilities';

/**
 * Desktop-only CLI completion. Requires INTRO_DESKTOP=1 (or Tauri-set env).
 * Spawns a local binary with the prompt on stdin / -p style args.
 */
export const POST: RequestHandler = async ({ request }) => {
	const caps = readDesktopCapabilities();
	if (!caps.cliAllowed) {
		return Response.json(
			{
				ok: false,
				code: 'external_blocked',
				message: 'CLI completion requires the desktop shell (INTRO_DESKTOP=1).'
			},
			{ status: 403 }
		);
	}

	let body: {
		binaryPath?: string;
		model?: string;
		prompt?: string;
		timeoutMs?: number;
	};
	try {
		body = await request.json();
	} catch {
		return Response.json(
			{ ok: false, code: 'invalid_json', message: 'Body must be JSON.' },
			{ status: 400 }
		);
	}

	const binary = body.binaryPath?.trim() || 'gemini';
	const prompt = body.prompt?.trim();
	if (!prompt) {
		return Response.json(
			{ ok: false, code: 'missing_prompt', message: 'prompt is required.' },
			{ status: 400 }
		);
	}

	const timeoutMs = body.timeoutMs ?? 60_000;
	const args = body.model ? ['-m', body.model, '-p', prompt] : ['-p', prompt];

	try {
		const text = await runCli(binary, args, timeoutMs);
		return Response.json({ ok: true, text });
	} catch (error) {
		const code =
			error && typeof error === 'object' && 'code' in error
				? String((error as { code: string }).code)
				: 'unreachable';
		const message = error instanceof Error ? error.message : 'CLI failed.';
		return Response.json({ ok: false, code, message }, { status: 422 });
	}
};

function runCli(binary: string, args: string[], timeoutMs: number): Promise<string> {
	return new Promise((resolve, reject) => {
		const child = spawn(binary, args, {
			stdio: ['ignore', 'pipe', 'pipe'],
			env: process.env
		});
		let stdout = '';
		let stderr = '';
		const timer = setTimeout(() => {
			child.kill('SIGKILL');
			reject(Object.assign(new Error(`CLI timed out after ${timeoutMs}ms.`), { code: 'timeout' }));
		}, timeoutMs);

		child.stdout.on('data', (chunk: Buffer) => {
			stdout += chunk.toString('utf8');
		});
		child.stderr.on('data', (chunk: Buffer) => {
			stderr += chunk.toString('utf8');
		});
		child.on('error', (err) => {
			clearTimeout(timer);
			reject(
				Object.assign(new Error(`CLI not reachable (${binary}): ${err.message}`), {
					code: 'unreachable'
				})
			);
		});
		child.on('close', (code) => {
			clearTimeout(timer);
			if (code !== 0) {
				reject(
					Object.assign(
						new Error(stderr.slice(0, 300) || `CLI exited with code ${code}`),
						{ code: 'unreachable' }
					)
				);
				return;
			}
			resolve(stdout);
		});
	});
}
