import { afterEach, describe, expect, it, vi } from 'vitest';
import { createPausableTimer } from './pausable-timer';

afterEach(() => {
	vi.useRealTimers();
});

describe('createPausableTimer', () => {
	it('fires once after the delay', () => {
		vi.useFakeTimers();
		const onFire = vi.fn();
		const timer = createPausableTimer(onFire, 1000);
		vi.advanceTimersByTime(999);
		expect(onFire).not.toHaveBeenCalled();
		vi.advanceTimersByTime(1);
		expect(onFire).toHaveBeenCalledTimes(1);
		timer.cancel();
	});

	it('pauses the remaining delay and resumes it', () => {
		vi.useFakeTimers();
		const onFire = vi.fn();
		const timer = createPausableTimer(onFire, 1000);
		vi.advanceTimersByTime(400);
		timer.pause();
		vi.advanceTimersByTime(5000);
		expect(onFire).not.toHaveBeenCalled();
		timer.resume();
		vi.advanceTimersByTime(599);
		expect(onFire).not.toHaveBeenCalled();
		vi.advanceTimersByTime(1);
		expect(onFire).toHaveBeenCalledTimes(1);
		timer.cancel();
	});

	it('cancel prevents a later fire', () => {
		vi.useFakeTimers();
		const onFire = vi.fn();
		const timer = createPausableTimer(onFire, 1000);
		timer.cancel();
		vi.advanceTimersByTime(5000);
		expect(onFire).not.toHaveBeenCalled();
	});
});
