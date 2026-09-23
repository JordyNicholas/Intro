/** Debounce a void callback; `flush` runs pending work immediately. */
export function debounce<Args extends unknown[]>(
	fn: (...args: Args) => void,
	ms: number
): ((...args: Args) => void) & { flush: () => void; cancel: () => void } {
	let timer: ReturnType<typeof setTimeout> | null = null;
	let lastArgs: Args | null = null;

	const run = (...args: Args) => {
		lastArgs = args;
		if (timer) clearTimeout(timer);
		timer = setTimeout(() => {
			timer = null;
			const pending = lastArgs;
			lastArgs = null;
			if (pending) fn(...pending);
		}, ms);
	};

	run.flush = () => {
		if (timer) {
			clearTimeout(timer);
			timer = null;
		}
		if (lastArgs) {
			const pending = lastArgs;
			lastArgs = null;
			fn(...pending);
		}
	};

	run.cancel = () => {
		if (timer) clearTimeout(timer);
		timer = null;
		lastArgs = null;
	};

	return run;
}
