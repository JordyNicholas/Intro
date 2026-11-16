import { M3_MOTION_DURATION_MS } from './m3-motion';

/**
 * Clear then write after a paint so repeating the same aria-live string
 * (3 → nothing → 3) is announced again.
 */
export function createLiveTextWriter(setLiveText: (value: string) => void) {
	let token = 0;
	return {
		write(text: string, afterPaint: () => Promise<unknown>) {
			const current = ++token;
			setLiveText('');
			return Promise.resolve(afterPaint()).then(() => {
				if (current !== token) return;
				setLiveText(text);
			});
		},
		cancel() {
			token += 1;
		}
	};
}

/** Debounce stepper-total announcements so rapid output toggles speak once. */
export function createTotalAnnouncer(
	announce: (text: string) => void,
	delayMs = M3_MOTION_DURATION_MS.medium2
) {
	let last: number | null | undefined;
	let primed = false;
	let timer: ReturnType<typeof setTimeout> | null = null;

	return {
		note(total: number | null, text: string, silent = false) {
			if (!primed) {
				primed = true;
				last = total;
				return;
			}
			if (total === last) return;
			last = total;
			// Restore/initial load pass silent. A user choosing the first
			// output is null → N and should speak once; N → null stays quiet.
			if (silent || total == null) return;
			if (timer) clearTimeout(timer);
			timer = setTimeout(() => {
				timer = null;
				announce(text);
			}, delayMs);
		},
		dispose() {
			if (timer) clearTimeout(timer);
			timer = null;
		}
	};
}
