import { afterEach, describe, expect, it, vi } from 'vitest';
import { createLiveTextWriter, createTotalAnnouncer } from './wizard-step-announce';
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

	it('announces the same known total again after the total became unknown', () => {
		vi.useFakeTimers();
		const announce = vi.fn();
		const announcer = createTotalAnnouncer(announce);
		announcer.note(null, 'Step count not set until you choose an output.');
		announcer.note(3, 'Now 3 steps.');
		vi.advanceTimersByTime(M3_MOTION_DURATION_MS.medium2);
		expect(announce).toHaveBeenCalledOnce();
		announcer.note(null, 'Step count not set until you choose an output.');
		vi.advanceTimersByTime(M3_MOTION_DURATION_MS.medium2);
		expect(announce).toHaveBeenCalledOnce();
		announcer.note(3, 'Now 3 steps.');
		vi.advanceTimersByTime(M3_MOTION_DURATION_MS.medium2);
		expect(announce).toHaveBeenCalledTimes(2);
		expect(announce).toHaveBeenLastCalledWith('Now 3 steps.');
		announcer.dispose();
	});
});

describe('createLiveTextWriter', () => {
	it('clears then writes so the same string is announced again', async () => {
		const seen: string[] = [];
		const writer = createLiveTextWriter((value) => {
			seen.push(value);
		});
		let release!: () => void;
		const afterPaint = () =>
			new Promise<void>((resolve) => {
				release = resolve;
			});
		const done = writer.write('Now 3 steps.', afterPaint);
		expect(seen).toEqual(['']);
		release();
		await done;
		expect(seen).toEqual(['', 'Now 3 steps.']);
		await writer.write('Now 3 steps.', async () => undefined);
		expect(seen).toEqual(['', 'Now 3 steps.', '', 'Now 3 steps.']);
		writer.cancel();
	});
});
