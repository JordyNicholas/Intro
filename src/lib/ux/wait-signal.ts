/** Indeterminate wait. After 10s, `onSlow(true)` so the screen can offer cancel. */
export function openWait(onSlow: (slow: boolean) => void, ms = 10_000) {
	const controller = new AbortController();
	onSlow(false);
	const timer = setTimeout(() => onSlow(true), ms);
	return {
		signal: controller.signal,
		cancel: () => controller.abort(),
		finish: () => {
			clearTimeout(timer);
			onSlow(false);
		}
	};
}

export function isAbortError(err: unknown): boolean {
	return err instanceof DOMException && err.name === 'AbortError';
}
