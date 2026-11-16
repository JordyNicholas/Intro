import { afterEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import axe from 'axe-core';
import { studioCopy } from '$lib/ux/studio-copy';
import { formatAxeViolations, partitionAxeViolations } from '$lib/testing/axe';
import ErrorCardHost from './ErrorCardHost.svelte';

const LONG_PATH = '/home/jane/.local/share/cursor/agent/bin/agent-linux-x64';

let screen: Awaited<ReturnType<typeof render>> | undefined;

afterEach(() => {
	screen?.unmount();
	screen = undefined;
});

describe('M3 ErrorCard', () => {
	it('shows EN title, summary, steps, and stays axe-clean', async () => {
		const onRetry = vi.fn();
		screen = await render(ErrorCardHost, { onRetry });
		const en = studioCopy('en');

		await expect.element(screen.getByText('Couldn’t connect')).toBeVisible();
		await expect.element(screen.getByText('Could not reach the provider.')).toBeVisible();
		await expect.element(screen.getByText('Check the endpoint or CLI binary path.')).toBeVisible();
		await expect.element(screen.getByRole('button', { name: en.setup.retest })).toBeVisible();

		const results = await axe.run(document.body);
		const { failing } = partitionAxeViolations(results.violations, [], { routeId: 'ErrorCard' });
		expect(formatAxeViolations(failing), formatAxeViolations(failing)).toBe('');
	});

	it('shows PT title, summary, and details labels', async () => {
		const onRetry = vi.fn();
		screen = await render(ErrorCardHost, {
			lang: 'pt',
			code: 'unauthorized',
			message: 'API key is required.',
			onRetry
		});
		const pt = studioCopy('pt');
		await expect.element(screen.getByText('Não foi possível conectar')).toBeVisible();
		await expect.element(screen.getByText('O provedor recusou a chave.')).toBeVisible();
		await expect.element(screen.getByText('Cole a chave de API de novo.')).toBeVisible();
		await expect
			.element(screen.getByRole('button', { name: pt.errorSurface.showDetails }))
			.toBeVisible();
		await expect.element(screen.getByRole('button', { name: pt.setup.retest })).toBeVisible();
	});

	it('keeps details collapsed and exposes aria-expanded / aria-controls', async () => {
		screen = await render(ErrorCardHost, { onRetry: () => undefined });
		const toggle = screen.getByRole('button', { name: 'Show details' });
		await expect.element(toggle).toBeVisible();
		expect(toggle.element().getAttribute('aria-expanded')).toBe('false');
		expect(toggle.element().getAttribute('aria-controls')).toBe('ai-test-error-details');

		const panel = document.getElementById('ai-test-error-details');
		expect(panel).not.toBeNull();
		expect(panel?.hasAttribute('hidden')).toBe(true);

		await userEvent.click(toggle);
		const hide = screen.getByRole('button', { name: 'Hide details' });
		await expect.element(hide).toBeVisible();
		expect(hide.element().getAttribute('aria-expanded')).toBe('true');
		expect(panel?.hasAttribute('hidden')).toBe(false);

		const pre = screen.container.querySelector('.error-card__pre');
		expect(pre).not.toBeNull();
		await expect.element(pre as HTMLElement).toBeVisible();
		expect(pre?.textContent).toContain(LONG_PATH);
		const style = getComputedStyle(pre as HTMLElement);
		expect(style.overflowWrap).toBe('anywhere');
		expect(style.maxHeight).toBe('192px');
		expect(style.whiteSpace).toBe('pre-wrap');
	});

	it('copies raw details and fires Retest without a modal', async () => {
		const writeText = vi.fn().mockResolvedValue(undefined);
		Object.defineProperty(navigator, 'clipboard', {
			configurable: true,
			value: { writeText }
		});
		const onRetry = vi.fn();
		screen = await render(ErrorCardHost, { onRetry });

		expect(screen.container.querySelector('[role="dialog"]')).toBeNull();
		expect(screen.container.querySelector('dialog')).toBeNull();
		const summary = screen.container.querySelector('.error-card__summary');
		expect(summary?.getAttribute('aria-live')).toBe('polite');
		expect(screen.container.querySelector('.error-card')?.getAttribute('aria-live')).toBeNull();

		await userEvent.click(screen.getByRole('button', { name: 'Show details' }));
		await userEvent.click(screen.getByRole('button', { name: 'Copy details' }));
		expect(writeText).toHaveBeenCalledOnce();
		expect(String(writeText.mock.calls[0]?.[0])).toContain(LONG_PATH);
		await expect.element(screen.getByRole('button', { name: 'Copied' })).toBeVisible();

		await userEvent.click(screen.getByRole('button', { name: 'Retest' }));
		expect(onRetry).toHaveBeenCalledOnce();
	});

	it('maps Workspace Trust Required to the trust hint', async () => {
		screen = await render(ErrorCardHost, {
			code: 'unreachable',
			message: 'Workspace Trust Required',
			onRetry: () => undefined
		});
		await expect.element(screen.getByText('Cursor CLI needs workspace trust.')).toBeVisible();
		await expect.element(screen.getByText('Update the CLI (it supports --trust).')).toBeVisible();
	});

	it('maps cli_workspace_trust to the CLI trust hint', async () => {
		screen = await render(ErrorCardHost, {
			code: 'cli_workspace_trust',
			message: 'Cursor CLI needs workspace trust.',
			onRetry: () => undefined
		});
		const summary = screen.container.querySelector('.error-card__summary');
		expect(summary?.textContent).toBe('Cursor CLI needs workspace trust.');
		await expect
			.element(screen.getByText('Or run it once in a terminal and accept the trust prompt.'))
			.toBeVisible();
	});

	it('shows schema_invalid as not strict JSON with expected ping next to received', async () => {
		screen = await render(ErrorCardHost, {
			code: 'schema_invalid',
			message: 'Model response was not valid JSON.',
			detail: 'sure, here is some prose',
			onRetry: () => undefined
		});
		await expect.element(screen.getByText('The response was not strict JSON.')).toBeVisible();
		await userEvent.click(screen.getByRole('button', { name: 'Show details' }));
		const pre = screen.container.querySelector('.error-card__pre');
		expect(pre?.textContent).toContain('Expected: {"ok":true}');
		expect(pre?.textContent).toContain('Received: sure, here is some prose');
	});
});
