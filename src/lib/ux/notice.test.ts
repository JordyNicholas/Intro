import { afterEach, describe, expect, it, vi } from 'vitest';
import { dismissNotice, getNotices, resetNotices, showNotice } from './notice';

afterEach(() => {
	vi.useRealTimers();
	resetNotices();
});

describe('notices', () => {
	it('keeps a confirmation briefly, then drops it', () => {
		vi.useFakeTimers();
		showNotice({ tone: 'ok', label: 'Updated', message: 'Profile saved.' });
		expect(getNotices()).toHaveLength(1);
		vi.advanceTimersByTime(4499);
		expect(getNotices()).toHaveLength(1);
		vi.advanceTimersByTime(1);
		expect(getNotices()).toHaveLength(0);
	});

	it('holds a caution until it is dismissed', () => {
		vi.useFakeTimers();
		const id = showNotice({ tone: 'caution', label: 'Check', message: 'Double-check the fields.' });
		vi.advanceTimersByTime(10_000);
		expect(getNotices()).toHaveLength(1);
		dismissNotice(id);
		expect(getNotices()).toHaveLength(0);
	});

	it('keeps the newest three', () => {
		for (const message of ['one', 'two', 'three', 'four']) {
			showNotice({ tone: 'fail', label: 'Issue', message, persist: true });
		}
		expect(getNotices().map((item) => item.message)).toEqual(['two', 'three', 'four']);
	});
});
