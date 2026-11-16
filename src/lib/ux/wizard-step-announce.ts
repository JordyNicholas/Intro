import { M3_MOTION_DURATION_MS } from './m3-motion';

/** Debounce stepper-total announcements so rapid output toggles speak once. */
export function createTotalAnnouncer(
	announce: (text: string) => void,
	delayMs = M3_MOTION_DURATION_MS.medium2
) {
	let last: number | null | undefined;
	let primed = false;
	let timer: ReturnType<typeof setTimeout> | null = null;

	return {
		note(total: number | null, text: string) {
			if (!primed) {
				primed = true;
				last = total;
				return;
			}
			if (total === last) return;
			const prev = last;
			last = total;
			// Restore/initial load go null → N. Only a user-caused change
			// between two known totals should speak.
			if (prev == null || total == null) return;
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
