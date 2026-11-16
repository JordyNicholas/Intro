import { describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import axe from 'axe-core';
import ButtonHost from './ButtonHost.svelte';
import { enableM3Ripples, RIPPLE_SAFETY_MS } from '$lib/ux/m3-ripple';
import { formatAxeViolations, partitionAxeViolations } from '$lib/testing/axe';

describe('M3 Button', () => {
	it('exposes a named filled control and fires click', async () => {
		const onclick = vi.fn();
		const screen = await render(ButtonHost, { onclick });
		const button = screen.getByRole('button', { name: 'Next' });
		await expect.element(button).toBeVisible();
		expect(button.element().className).toContain('btn-primary');
		expect(button.element().className).toContain('m3-btn');
		expect(button.element().className).toContain('m3-state-layer');
		expect(button.element().className).toContain('rounded-full');
		await userEvent.click(button);
		expect(onclick).toHaveBeenCalledOnce();
	});

	it('keeps the state-layer class on outlined and text variants and skips it visually when disabled', async () => {
		const outlined = await render(ButtonHost, { variant: 'outlined', label: 'Outlined' });
		expect(outlined.getByRole('button', { name: 'Outlined' }).element().className).toContain(
			'm3-state-layer'
		);
		expect(outlined.getByRole('button', { name: 'Outlined' }).element().className).toContain(
			'btn-outline'
		);
		outlined.unmount();

		const text = await render(ButtonHost, { variant: 'text', label: 'Text' });
		expect(text.getByRole('button', { name: 'Text' }).element().className).toContain(
			'm3-state-layer'
		);
		expect(text.getByRole('button', { name: 'Text' }).element().className).toContain(
			'btn-secondary'
		);
		text.unmount();

		const disabled = await render(ButtonHost, { disabled: true, label: 'Disabled' });
		const control = disabled.getByRole('button', { name: 'Disabled' }).element();
		expect(control.className).toContain('m3-state-layer');
		expect(control).toHaveProperty('disabled', true);
		expect(getComputedStyle(control, '::before').content).toBe('none');
		const results = await axe.run(disabled.container);
		const { failing } = partitionAxeViolations(results.violations, [], {
			routeId: 'Button-disabled'
		});
		expect(formatAxeViolations(failing), formatAxeViolations(failing)).toBe('');
	});

	it('adds a pointer-origin ripple on press and skips it when disabled', async () => {
		const screen = await render(ButtonHost, { label: 'Ripple' });
		const stop = enableM3Ripples(screen.container);
		const button = screen.getByRole('button', { name: 'Ripple' }).element();
		const rect = button.getBoundingClientRect();
		button.dispatchEvent(
			new PointerEvent('pointerdown', {
				bubbles: true,
				clientX: rect.left + 12,
				clientY: rect.top + 8,
				button: 0
			})
		);
		const ripple = button.querySelector('.m3-ripple') as HTMLElement | null;
		expect(ripple).not.toBeNull();
		expect(ripple?.style.left).toBe('12px');
		expect(ripple?.style.top).toBe('8px');
		stop();
		screen.unmount();

		const disabled = await render(ButtonHost, { disabled: true, label: 'No ripple' });
		const stopDisabled = enableM3Ripples(disabled.container);
		const control = disabled.getByRole('button', { name: 'No ripple' }).element();
		control.dispatchEvent(
			new PointerEvent('pointerdown', { bubbles: true, clientX: 12, clientY: 8, button: 0 })
		);
		expect(control.querySelector('.m3-ripple')).toBeNull();
		stopDisabled();
	});

	it('does not create a ripple under reduced motion', async () => {
		const original = window.matchMedia;
		window.matchMedia = ((query: string) => ({
			matches: String(query).includes('reduce'),
			media: query,
			onchange: null,
			addListener() {},
			removeListener() {},
			addEventListener() {},
			removeEventListener() {},
			dispatchEvent() {
				return false;
			}
		})) as typeof window.matchMedia;
		const screen = await render(ButtonHost, { label: 'Quiet' });
		const stop = enableM3Ripples(screen.container);
		const button = screen.getByRole('button', { name: 'Quiet' }).element();
		button.dispatchEvent(
			new PointerEvent('pointerdown', { bubbles: true, clientX: 12, clientY: 8, button: 0 })
		);
		expect(button.querySelector('.m3-ripple')).toBeNull();
		stop();
		screen.unmount();
		window.matchMedia = original;
	});

	it('removes the ripple if animationend never fires', async () => {
		const screen = await render(ButtonHost, { label: 'Ripple safety' });
		const stop = enableM3Ripples(screen.container);
		const style = document.createElement('style');
		style.textContent = '.m3-ripple { animation: none !important; }';
		document.head.append(style);
		const button = screen.getByRole('button', { name: 'Ripple safety' }).element();
		button.dispatchEvent(
			new PointerEvent('pointerdown', {
				bubbles: true,
				clientX: 12,
				clientY: 8,
				button: 0
			})
		);
		expect(button.querySelector('.m3-ripple')).not.toBeNull();
		await expect
			.poll(() => button.querySelector('.m3-ripple'), { timeout: RIPPLE_SAFETY_MS + 400 })
			.toBeNull();
		style.remove();
		stop();
	});
});
