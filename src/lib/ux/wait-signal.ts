/**
 * Abortable wait. Pass `onSlow` only when the screen offers cancel after ~10s.
 * Tailor/revise uses GenerationView cancel immediately, so it omits the callback.
 */
export function openWait(onSlow?: (slow: boolean) => void, ms = 10_000) {
	const controller = new AbortController();
	let timer: ReturnType<typeof setTimeout> | undefined;
	if (onSlow) {
		onSlow(false);
		timer = setTimeout(() => onSlow(true), ms);
	}
	return {
		signal: controller.signal,
		cancel: () => controller.abort(),
		finish: () => {
			if (timer) clearTimeout(timer);
			onSlow?.(false);
		}
	};
}

export function isAbortError(err: unknown): boolean {
	return err instanceof DOMException && err.name === 'AbortError';
}
