import { describe, expect, it } from 'vitest';
import { hasConfiguredConnection, studioHomeHref, connectionLabel } from './connection-store';
import type { AiConnection } from '$lib/domain/ai-connection';

const ready: AiConnection = {
	kind: 'api',
	provider: 'gemini',
	model: 'gemini-flash-latest',
	apiKey: 'sk-test',
	status: 'ready'
};

const manual: AiConnection = {
	kind: 'manual',
	provider: 'manual',
	status: 'manual'
};

describe('connection session helpers', () => {
	it('treats ready and manual as configured', () => {
		expect(hasConfiguredConnection(ready)).toBe(true);
		expect(hasConfiguredConnection(manual)).toBe(true);
		expect(hasConfiguredConnection(null)).toBe(false);
		expect(
			hasConfiguredConnection({
				kind: 'api',
				provider: 'gemini',
				status: 'needs_setup'
			})
		).toBe(false);
	});

	it('sends configured sessions to the studio, not marketing', () => {
		expect(studioHomeHref(ready)).toBe('/app');
		expect(studioHomeHref(manual)).toBe('/app');
		expect(studioHomeHref(null)).toBe('/');
		expect(studioHomeHref(null, true)).toBe('/app');
	});

	it('labels connected providers', () => {
		expect(connectionLabel(ready)).toBe('Connected · gemini · gemini-flash-latest');
		expect(connectionLabel(manual)).toBe('Manual only');
		expect(
			connectionLabel({
				kind: 'api',
				provider: 'openai',
				model: 'gpt-4.1-mini',
				status: 'ready',
				secretRef: 'session'
			})
		).toBe('Connected · openai · gpt-4.1-mini · re-enter key');
	});
});
