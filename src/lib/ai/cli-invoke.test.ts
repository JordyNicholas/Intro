import { describe, expect, it } from 'vitest';
import {
	buildCliArgs,
	buildListModelsArgs,
	defaultBinaryFor,
	parseCursorModelList,
	stripAnsi,
	unwrapCliStdout
} from './cli-invoke';

describe('cli-invoke', () => {
	it('defaults binaries per provider', () => {
		expect(defaultBinaryFor('cursor-cli')).toBe('agent');
		expect(defaultBinaryFor('gemini-cli')).toBe('gemini');
		expect(defaultBinaryFor('claude-code')).toBe('claude');
	});

	it('builds Cursor print-mode args with ask mode and json output, prompt not on argv', () => {
		expect(buildCliArgs('cursor-cli', 'auto')).toEqual([
			'-p',
			'--trust',
			'--output-format',
			'json',
			'--mode',
			'ask',
			'--model',
			'auto'
		]);
	});

	it('builds Gemini -m args without a prompt token', () => {
		expect(buildCliArgs('gemini-cli', 'gemini-2.5-flash')).toEqual(['-m', 'gemini-2.5-flash']);
		expect(buildCliArgs('gemini-cli', undefined)).toEqual([]);
	});

	it('builds Claude -p args without a prompt token', () => {
		expect(buildCliArgs('claude-code', 'sonnet')).toEqual(['-p', '--model', 'sonnet']);
	});

	it('lists models only for Cursor CLI', () => {
		expect(buildListModelsArgs('cursor-cli')).toEqual(['--trust', '--list-models']);
		expect(buildListModelsArgs('gemini-cli')).toBeNull();
	});

	it('strips ANSI SGR sequences including ESC via \\x1b', () => {
		expect(stripAnsi('\u001b[36mauto\u001b[39m \u001b[2m- Auto\u001b[22m')).toBe('auto - Auto');
		expect(stripAnsi('\x1b[1;31mred\x1b[0m plain')).toBe('red plain');
		expect(stripAnsi('no color')).toBe('no color');
	});

	it('parses Cursor model list lines and strips ANSI', () => {
		const colored = stripAnsi('\u001b[36mauto\u001b[39m \u001b[2m- Auto\u001b[22m');
		expect(colored).toBe('auto - Auto');

		const models = parseCursorModelList(`
Available models:
auto - Auto
composer-2.5 - Composer 2.5
gpt-5.6-medium - GPT-5.6
`);
		expect(models).toEqual([
			{ id: 'auto', label: 'Auto' },
			{ id: 'composer-2.5', label: 'Composer 2.5' },
			{ id: 'gpt-5.6-medium', label: 'GPT-5.6' }
		]);
	});

	it('unwraps Cursor --output-format json envelopes', () => {
		const stdout = JSON.stringify({
			type: 'result',
			subtype: 'success',
			is_error: false,
			result: '{"ok":true}',
			session_id: 'abc'
		});
		expect(unwrapCliStdout('cursor-cli', stdout)).toBe('{"ok":true}');
		expect(unwrapCliStdout('gemini-cli', stdout).startsWith('{')).toBe(true);
		expect(unwrapCliStdout('cursor-cli', 'plain text ok')).toBe('plain text ok');
		expect(unwrapCliStdout('cursor-cli', `noise\n${stdout}\n`)).toBe('{"ok":true}');
	});

	it('surfaces Cursor envelope errors', () => {
		const stdout = JSON.stringify({
			type: 'result',
			is_error: true,
			result: 'Authentication required'
		});
		expect(() => unwrapCliStdout('cursor-cli', stdout)).toThrow(/Authentication required/);
	});
});
