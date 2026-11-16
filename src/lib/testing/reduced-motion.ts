/** Stub `prefers-reduced-motion: reduce` for browser component tests. */
export function stubReducedMotion() {
	const original = window.matchMedia;
	window.matchMedia = ((query: string) => ({
		matches: String(query).includes('reduce'),
		media: query,
		onchange: null,
		addListener() {},
		removeListener() {},
		addEventListener() {},
		removeEventListener() {},
		dispatchEvent() {
			return false;
		}
	})) as typeof window.matchMedia;
	return () => {
		window.matchMedia = original;
	};
}
