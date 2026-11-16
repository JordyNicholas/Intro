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
		announcer.note(3, 'Step 2 of 3');
		announcer.note(2, 'Step 2 of 2');
		expect(announce).not.toHaveBeenCalled();
		vi.advanceTimersByTime(M3_MOTION_DURATION_MS.medium2);
		expect(announce).toHaveBeenCalledOnce();
		expect(announce).toHaveBeenCalledWith('Step 2 of 2');
		announcer.dispose();
	});
});
