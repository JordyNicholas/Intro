import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	dismissNotice,
	getNotices,
	pauseNoticeTimer,
	resetNotices,
	resumeNoticeTimer,
	showNotice
} from './notice';
import { studioCopy } from './studio-copy';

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

	it('pauses auto-dismiss while hovered or focused and resumes the remainder', () => {
		vi.useFakeTimers();
		const id = showNotice({ tone: 'ok', label: 'Updated', message: 'Profile saved.' });
		vi.advanceTimersByTime(2000);
		pauseNoticeTimer(id);
		vi.advanceTimersByTime(10_000);
		expect(getNotices()).toHaveLength(1);
		resumeNoticeTimer(id);
		vi.advanceTimersByTime(2499);
		expect(getNotices()).toHaveLength(1);
		vi.advanceTimersByTime(1);
		expect(getNotices()).toHaveLength(0);
	});

	it('keeps a localize resolver so the notice can re-render in another language', () => {
		showNotice({
			tone: 'ok',
			label: 'Updated',
			message: 'Profile saved.',
			persist: true,
			localize: (c) => ({ label: c.updated, message: c.profile.profileSaved })
		});
		const item = getNotices()[0];
		expect(item?.localize?.(studioCopy('pt'))).toEqual({
			label: 'Atualizado',
			message: 'Perfil salvo.'
		});
		expect(item?.localize?.(studioCopy('en'))).toEqual({
			label: 'Updated',
			message: 'Profile saved.'
		});
	});
});
