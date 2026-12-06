import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { cp, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** Start only the staged files, outside the checkout, with no automatic npm installs. */
export async function verifyPackagedStudio(stagedDir, bun = process.execPath) {
	const temporary = await mkdtemp(join(tmpdir(), 'intro-packaged-studio-'));
	try {
		const isolated = join(temporary, 'studio');
		await cp(stagedDir, isolated, { recursive: true });
		const env = { ...process.env, HOST: '127.0.0.1', PORT: '0', INTRO_DESKTOP: '1' };
		delete env.ORIGIN;
		delete env.SOCKET_PATH;
		delete env.NODE_PATH;
		delete env.INTRO_DATABASE_URL;
		const server = spawn(bun, ['--no-install', 'index.js'], {
			cwd: isolated,
			env,
			stdio: ['ignore', 'pipe', 'pipe']
		});
		let logs = '';
		let timer;
		const stopped = once(server, 'close').catch(() => []);
		try {
			const address = await new Promise((resolve, reject) => {
				timer = setTimeout(() => reject(new Error('Studio did not start in 30 seconds')), 30_000);
				server.once('error', reject);
				server.once('exit', (code) => reject(new Error(`Studio exited (${code})`)));
				server.stderr.on('data', (chunk) => (logs += chunk));
				server.stdout.on('data', (chunk) => {
					logs += chunk;
					const match = /Listening on (http:\/\/127\.0\.0\.1:\d+)/.exec(logs);
					if (match) resolve(match[1]);
				});
			});
			const response = await fetch(address, { signal: AbortSignal.timeout(15_000) });
			const html = await response.text();
			if (!response.ok || !html.includes('Start without AI')) {
				throw new Error(`Studio landing page failed (HTTP ${response.status})`);
			}
		} catch (error) {
			throw new Error(`Packaged Studio smoke check failed: ${error.message}\n${logs}`, {
				cause: error
			});
		} finally {
			clearTimeout(timer);
			server.kill('SIGKILL');
			await stopped;
		}
	} finally {
		await rm(temporary, { recursive: true, force: true });
	}
	console.log('Packaged Studio served its landing page outside the checkout.');
}
