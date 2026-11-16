import { describe, expect, it, vi } from 'vitest';
import { createHoverFocusGate } from './hover-focus-gate';

function focusEvent(
	related: object | null,
	current: { contains: (node: unknown) => boolean }
): FocusEvent {
	return {
		currentTarget: current,
		relatedTarget: related
	} as unknown as FocusEvent;
}

describe('createHoverFocusGate', () => {
	it('pauses on mouseenter and resumes on mouseleave', () => {
		const onChange = vi.fn();
		const gate = createHoverFocusGate(onChange);
		gate.mouseenter();
		expect(gate.paused).toBe(true);
		expect(gate.hover).toBe(true);
		expect(onChange).toHaveBeenCalledWith(true);
		gate.mouseleave();
		expect(gate.paused).toBe(false);
		expect(onChange).toHaveBeenLastCalledWith(false);
	});

	it('pauses on focusin and resumes on focusout leaving the root', () => {
		const onChange = vi.fn();
		const gate = createHoverFocusGate(onChange);
		const outside = {};
		const root = { contains: (node: unknown) => node !== outside };
		gate.focusin();
		expect(gate.paused).toBe(true);
		expect(gate.focusWithin).toBe(true);
		gate.focusout(focusEvent(outside, root));
		expect(gate.paused).toBe(false);
		expect(onChange).toHaveBeenLastCalledWith(false);
	});

	it('stays paused when hover and focus overlap and only one leaves', () => {
		const onChange = vi.fn();
		const gate = createHoverFocusGate(onChange);
		const child = {};
		const outside = {};
		const root = { contains: (node: unknown) => node === child };

		gate.mouseenter();
		gate.focusin();
		expect(onChange).toHaveBeenCalledTimes(1);
		expect(gate.paused).toBe(true);

		gate.mouseleave();
		expect(gate.paused).toBe(true);
		expect(onChange).toHaveBeenCalledTimes(1);

		gate.focusout(focusEvent(child, root));
		expect(gate.paused).toBe(true);

		gate.focusout(focusEvent(outside, root));
		expect(gate.paused).toBe(false);
		expect(onChange).toHaveBeenLastCalledWith(false);
	});
});
