import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTotalAnnouncer } from './wizard-step-announce';
import { M3_MOTION_DURATION_MS } from './m3-motion';

describe('createTotalAnnouncer', () => {
	afterEach(() => {
		vi.useRealTimers();
	});

	it('announces a total change once after the debounce, skipping the first paint', () => {
		vi.useFakeTimers();
		const announce = vi.fn();
		const announcer = createTotalAnnouncer(announce);
		announcer.note(null, 'Step 2');
		expect(announce).not.toHaveBeenCalled();
		announcer.note(3, 'Now 3 steps.');
		announcer.note(2, 'Now 2 steps.');
		expect(announce).not.toHaveBeenCalled();
		vi.advanceTimersByTime(M3_MOTION_DURATION_MS.medium2);
		expect(announce).toHaveBeenCalledOnce();
		expect(announce).toHaveBeenCalledWith('Now 2 steps.');
		announcer.dispose();
	});

	it('announces once when the user makes the total known after first paint', () => {
		vi.useFakeTimers();
		const announce = vi.fn();
		const announcer = createTotalAnnouncer(announce);
		announcer.note(null, 'Step count not set until you choose an output.');
		announcer.note(3, 'Now 3 steps.');
		expect(announce).not.toHaveBeenCalled();
		vi.advanceTimersByTime(M3_MOTION_DURATION_MS.medium2);
		expect(announce).toHaveBeenCalledOnce();
		expect(announce).toHaveBeenCalledWith('Now 3 steps.');
		announcer.dispose();
	});

	it('does not announce restore or initial load', () => {
		vi.useFakeTimers();
		const announce = vi.fn();
		const announcer = createTotalAnnouncer(announce);
		announcer.note(null, 'Step count not set until you choose an output.', true);
		announcer.note(3, 'Now 3 steps.', true);
		vi.advanceTimersByTime(M3_MOTION_DURATION_MS.medium2);
		expect(announce).not.toHaveBeenCalled();
		announcer.note(3, 'Now 3 steps.');
		vi.advanceTimersByTime(M3_MOTION_DURATION_MS.medium2);
		expect(announce).not.toHaveBeenCalled();
		announcer.dispose();
	});

	it('does not announce when the total becomes unknown', () => {
		vi.useFakeTimers();
		const announce = vi.fn();
		const announcer = createTotalAnnouncer(announce);
		announcer.note(3, 'Now 3 steps.');
		announcer.note(null, 'Step count not set until you choose an output.');
		vi.advanceTimersByTime(M3_MOTION_DURATION_MS.medium2);
		expect(announce).not.toHaveBeenCalled();
		announcer.dispose();
	});
});
