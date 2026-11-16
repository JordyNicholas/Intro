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
