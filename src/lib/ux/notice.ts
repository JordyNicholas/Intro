import { createPausableTimer, type PausableTimer } from './pausable-timer';
import type { studioCopy } from './studio-copy';

export type NoticeTone = 'ok' | 'caution' | 'fail';

export type StudioCopy = ReturnType<typeof studioCopy>;

export type NoticeLocalize = (copy: StudioCopy) => { label: string; message: string };

export type NoticeItem = {
	id: number;
	tone: NoticeTone;
	label: string;
	message: string;
	localize?: NoticeLocalize;
};

type Listener = () => void;

let seq = 0;
let items: NoticeItem[] = [];
const listeners = new Set<Listener>();
const timers = new Map<number, PausableTimer>();

const AUTO_DISMISS_MS = 4500;
const MAX_NOTICES = 3;

function emit() {
	for (const listener of listeners) listener();
}

export function getNotices(): NoticeItem[] {
	return items;
}

export function subscribeNotices(listener: Listener): () => void {
	listeners.add(listener);
	return () => listeners.delete(listener);
}

export function dismissNotice(id: number): void {
	const timer = timers.get(id);
	timer?.cancel();
	timers.delete(id);
	const next = items.filter((item) => item.id !== id);
	if (next.length === items.length) return;
	items = next;
	emit();
}

export function pauseNoticeTimer(id: number): void {
	timers.get(id)?.pause();
}

export function resumeNoticeTimer(id: number): void {
	timers.get(id)?.resume();
}

/**
 * A result that should stay in view. Confirmations dismiss on their own.
 * Caution and failure stay until dismissed, because the reader still has to act.
 */
export function showNotice(input: {
	tone: NoticeTone;
	label: string;
	message: string;
	persist?: boolean;
	localize?: NoticeLocalize;
}): number {
	const id = ++seq;
	const persist = input.persist ?? input.tone !== 'ok';
	items = [
		...items,
		{
			id,
			tone: input.tone,
			label: input.label,
			message: input.message,
			localize: input.localize
		}
	].slice(-MAX_NOTICES);
	if (!persist) {
		timers.set(
			id,
			createPausableTimer(() => dismissNotice(id), AUTO_DISMISS_MS)
		);
	}
	emit();
	return id;
}

export function resetNotices(): void {
	for (const timer of timers.values()) timer.cancel();
	timers.clear();
	items = [];
	seq = 0;
	emit();
}
