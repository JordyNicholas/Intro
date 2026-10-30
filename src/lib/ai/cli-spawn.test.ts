import { describe, expect, it } from 'vitest';
import { buildCliArgs } from './cli-invoke';
import { buildSpawnTarget, winQuoteArg } from './cli-resolve';
import { runCliProcess } from './cli-spawn';

const STDIN_PROMPT = 'say "hello"\nlinha com ç, ã e é';

describe('runCliProcess stdin', () => {
	it('echoes quotes, newlines, and ç/ã/é byte-identical, including the win32 cmd path', async () => {
		const result = await runCliProcess(
			process.execPath,
			['-e', 'process.stdin.pipe(process.stdout)'],
			5_000,
			process.env,
			{ stdin: STDIN_PROMPT }
		);
		expect(Buffer.from(result.stdout, 'utf8').equals(Buffer.from(STDIN_PROMPT, 'utf8'))).toBe(true);

		for (const provider of ['cursor-cli', 'gemini-cli', 'claude-code'] as const) {
			const args = buildCliArgs(provider, 'auto');
			expect(args.join('\0')).not.toContain(STDIN_PROMPT);
			expect(args.some((arg) => arg.includes('"') || arg.includes('\n') || /[çãé]/.test(arg))).toBe(
				false
			);
			const cmdLine = [
				winQuoteArg('C:\\Users\\me\\.local\\bin\\agent.cmd'),
				...args.map(winQuoteArg)
			].join(' ');
			expect(cmdLine).not.toContain(STDIN_PROMPT);
			expect(cmdLine).not.toMatch(/ç|ã|é/);
			const winTarget = buildSpawnTarget(
				'C:\\Users\\me\\.local\\bin\\agent.cmd',
				args,
				{ ...process.env, ComSpec: 'C:\\Windows\\System32\\cmd.exe' },
				'win32'
			);
			expect(winTarget.command.toLowerCase()).toContain('cmd.exe');
			expect(winTarget.args.join(' ')).not.toContain(STDIN_PROMPT);
		}
	});
});
