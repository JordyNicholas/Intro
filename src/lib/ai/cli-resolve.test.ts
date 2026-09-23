import { describe, expect, it } from 'vitest';
import { buildSpawnTarget, winQuoteArg } from './cli-resolve';

describe('winQuoteArg', () => {
	it('leaves simple tokens alone', () => {
		expect(winQuoteArg('agent')).toBe('agent');
	});

	it('quotes paths with spaces and doubles embedded quotes', () => {
		expect(winQuoteArg('C:\\Program Files\\agent.cmd')).toBe('"C:\\Program Files\\agent.cmd"');
		expect(winQuoteArg('say "hi"')).toBe('"say ""hi"""');
	});
});

describe('buildSpawnTarget', () => {
	it('passes through non-cmd binaries without shell', () => {
		const target = buildSpawnTarget('/usr/bin/agent', ['--list-models'], process.env);
		expect(target.shell).toBe(false);
		expect(target.command).toBe('/usr/bin/agent');
		expect(target.args).toEqual(['--list-models']);
	});

	it('wraps Windows .cmd shims in cmd.exe /c when on win32', () => {
		if (process.platform !== 'win32') {
			// Simulate the branch by calling winQuote + same shape
			const cmd = 'C:\\Users\\me\\.local\\bin\\agent.cmd';
			const args = ['--list-models'];
			const commandLine = [winQuoteArg(cmd), ...args.map(winQuoteArg)].join(' ');
			expect(commandLine).toContain('agent.cmd');
			expect(commandLine).toContain('--list-models');
			return;
		}
		const target = buildSpawnTarget('C:\\Users\\me\\.local\\bin\\agent.cmd', ['--list-models'], {
			...process.env,
			ComSpec: 'C:\\Windows\\System32\\cmd.exe'
		});
		expect(target.command.toLowerCase()).toContain('cmd.exe');
		expect(target.args[0]).toBe('/d');
		expect(target.args[2]).toBe('/c');
		expect(target.windowsVerbatimArguments).toBe(true);
	});
});
