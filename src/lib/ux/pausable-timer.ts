/** Auto-dismiss timer that can pause while the person is on the notice. */

export type PausableTimer = {
	pause: () => void;
	resume: () => void;
	cancel: () => void;
};

export function createPausableTimer(onFire: () => void, ms: number): PausableTimer {
	let remaining = Math.max(0, ms);
	let startedAt = 0;
	let handle: ReturnType<typeof setTimeout> | null = null;
	let paused = false;
	let cancelled = false;

	function arm() {
		if (cancelled || paused) return;
		startedAt = Date.now();
		handle = setTimeout(() => {
			handle = null;
			if (cancelled) return;
			onFire();
		}, remaining);
	}

	arm();

	return {
		pause() {
			if (cancelled || paused || handle === null) return;
			clearTimeout(handle);
			handle = null;
			remaining = Math.max(0, remaining - (Date.now() - startedAt));
			paused = true;
		},
		resume() {
			if (cancelled || !paused) return;
			paused = false;
			arm();
		},
		cancel() {
			cancelled = true;
			paused = false;
			if (handle !== null) clearTimeout(handle);
			handle = null;
		}
	};
}
