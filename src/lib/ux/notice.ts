export type NoticeTone = 'ok' | 'caution' | 'fail';

export type NoticeItem = {
	id: number;
	tone: NoticeTone;
	label: string;
	message: string;
};

type Listener = () => void;

let seq = 0;
let items: NoticeItem[] = [];
const listeners = new Set<Listener>();
const timers = new Map<number, ReturnType<typeof setTimeout>>();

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
	if (timer) clearTimeout(timer);
	timers.delete(id);
	const next = items.filter((item) => item.id !== id);
	if (next.length === items.length) return;
	items = next;
	emit();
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
}): number {
	const id = ++seq;
	const persist = input.persist ?? input.tone !== 'ok';
	items = [...items, { id, tone: input.tone, label: input.label, message: input.message }].slice(
		-MAX_NOTICES
	);
	if (!persist) {
		timers.set(
			id,
			setTimeout(() => dismissNotice(id), AUTO_DISMISS_MS)
		);
	}
	emit();
	return id;
}

export function resetNotices(): void {
	for (const timer of timers.values()) clearTimeout(timer);
	timers.clear();
	items = [];
	seq = 0;
	emit();
}
