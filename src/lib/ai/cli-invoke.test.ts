import { describe, expect, it } from 'vitest';
import {
	buildCliArgs,
	buildListModelsArgs,
	defaultBinaryFor,
	parseCursorModelList,
	stripAnsi
} from './cli-invoke';

describe('cli-invoke', () => {
	it('defaults binaries per provider', () => {
		expect(defaultBinaryFor('cursor-cli')).toBe('agent');
		expect(defaultBinaryFor('gemini-cli')).toBe('gemini');
		expect(defaultBinaryFor('claude-code')).toBe('claude');
	});

	it('builds Cursor print-mode args with ask mode', () => {
		expect(buildCliArgs('cursor-cli', 'auto', 'Return {"ok":true}')).toEqual([
			'-p',
			'--output-format',
			'text',
			'--mode',
			'ask',
			'--model',
			'auto',
			'Return {"ok":true}'
		]);
	});

	it('builds Gemini -m / -p args', () => {
		expect(buildCliArgs('gemini-cli', 'gemini-2.5-flash', 'hi')).toEqual([
			'-m',
			'gemini-2.5-flash',
			'-p',
			'hi'
		]);
	});

	it('builds Claude -p args', () => {
		expect(buildCliArgs('claude-code', 'sonnet', 'hi')).toEqual(['-p', '--model', 'sonnet', 'hi']);
	});

	it('lists models only for Cursor CLI', () => {
		expect(buildListModelsArgs('cursor-cli')).toEqual(['--list-models']);
		expect(buildListModelsArgs('gemini-cli')).toBeNull();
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
});
