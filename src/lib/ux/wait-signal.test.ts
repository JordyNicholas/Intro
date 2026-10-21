import { afterEach, describe, expect, it, vi } from 'vitest';
import { isAbortError, openWait } from './wait-signal';

describe('openWait', () => {
	afterEach(() => {
		vi.useRealTimers();
	});

	it('offers cancel only after about ten seconds', () => {
		vi.useFakeTimers();
		const slow: boolean[] = [];
		const wait = openWait((value) => slow.push(value));
		expect(slow).toEqual([false]);
		vi.advanceTimersByTime(9_999);
		expect(slow).toEqual([false]);
		vi.advanceTimersByTime(1);
		expect(slow).toEqual([false, true]);
		wait.finish();
		expect(slow).toEqual([false, true, false]);
		expect(wait.signal.aborted).toBe(false);
	});

	it('cancel aborts the in-flight request', () => {
		const wait = openWait();
		wait.cancel();
		expect(wait.signal.aborted).toBe(true);
		expect(isAbortError(new DOMException('The operation was aborted.', 'AbortError'))).toBe(true);
		expect(isAbortError(new Error('Could not reach the service.'))).toBe(false);
		wait.finish();
		expect(wait.signal.aborted).toBe(true);
	});

	it('skips the slow timer when no callback is passed', () => {
		vi.useFakeTimers();
		const wait = openWait();
		vi.advanceTimersByTime(20_000);
		expect(wait.signal.aborted).toBe(false);
		wait.finish();
	});
});
