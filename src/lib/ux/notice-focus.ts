/** After a global notice is dismissed, keep focus on a control — not `document.body`. */

function moveFocus(el: HTMLElement | null): boolean {
	if (!el) return false;
	if (!el.hasAttribute('tabindex')) el.tabIndex = -1;
	el.focus();
	return true;
}

export function focusAfterNoticeDismiss(): void {
	if (moveFocus(document.querySelector<HTMLElement>('.notice .notice__dismiss'))) return;
	if (moveFocus(document.querySelector<HTMLElement>('[data-notice-focus]'))) return;
	if (moveFocus(document.querySelector<HTMLElement>('h1, h2, h3'))) return;
	moveFocus(document.querySelector<HTMLElement>('main'));
}
