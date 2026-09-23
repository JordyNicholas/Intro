import { describe, expect, it, vi } from 'vitest';
import { debounce } from './debounce';

describe('debounce', () => {
	it('delays until idle then calls once with latest args', () => {
		vi.useFakeTimers();
		const fn = vi.fn();
		const d = debounce(fn, 400);
		d('a');
		d('b');
		d('c');
		expect(fn).not.toHaveBeenCalled();
		vi.advanceTimersByTime(400);
		expect(fn).toHaveBeenCalledTimes(1);
		expect(fn).toHaveBeenCalledWith('c');
		vi.useRealTimers();
	});

	it('flush runs pending work immediately', () => {
		vi.useFakeTimers();
		const fn = vi.fn();
		const d = debounce(fn, 400);
		d(1);
		d.flush();
		expect(fn).toHaveBeenCalledWith(1);
		vi.advanceTimersByTime(400);
		expect(fn).toHaveBeenCalledTimes(1);
		vi.useRealTimers();
	});

	it('cancel drops pending work', () => {
		vi.useFakeTimers();
		const fn = vi.fn();
		const d = debounce(fn, 400);
		d(1);
		d.cancel();
		vi.advanceTimersByTime(400);
		expect(fn).not.toHaveBeenCalled();
		vi.useRealTimers();
	});
});
