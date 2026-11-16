import { afterEach, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import NoticeRegion from './NoticeRegion.svelte';
import StudioLangHost from '$lib/testing/StudioLangHost.svelte';
import StudioNoticeHost from '$lib/testing/StudioNoticeHost.svelte';
import { getNotices, resetNotices, showNotice, type NoticeItem } from '$lib/ux/notice';
import { studioCopy } from '$lib/ux/studio-copy';

const storeFail = {
	tone: 'fail' as const,
	label: 'Issue',
	message: 'Could not reach Acme Cloud.'
};

const previewFail: NoticeItem[] = [
	{ id: 99, tone: 'fail', label: 'Issue', message: 'Preview-only notice for Jane Doe.' }
];

const previewOk: NoticeItem[] = [
	{ id: 100, tone: 'ok', label: 'Saved', message: 'Jane Doe profile kept.' }
];

afterEach(() => {
	resetNotices();
});

describe('NoticeRegion', () => {
	it('store mode shows store items and dismiss calls dismissNotice', async () => {
		showNotice(storeFail);
		expect(getNotices()).toHaveLength(1);

		const screen = await render(NoticeRegion, {}, { wrapper: StudioLangHost });
		await expect.element(screen.getByText('Could not reach Acme Cloud.')).toBeVisible();
		const region = screen.container.querySelector('.notice-region');
		expect(region?.getAttribute('aria-live')).toBe('polite');
		expect(screen.container.querySelector('[data-tone="fail"]')?.getAttribute('role')).toBe(
			'alert'
		);

		await userEvent.click(screen.getByRole('button', { name: /Dismiss/i }));
		expect(getNotices()).toEqual([]);
	});

	it('preview mode ignores the store and dismiss is a no-op', async () => {
		showNotice(storeFail);
		expect(getNotices()).toHaveLength(1);

		const screen = await render(
			NoticeRegion,
			{ previewItems: previewFail },
			{ wrapper: StudioLangHost }
		);
		await expect.element(screen.getByText('Preview-only notice for Jane Doe.')).toBeVisible();
		expect(screen.container.textContent).not.toContain('Could not reach Acme Cloud.');

		await userEvent.click(screen.getByRole('button', { name: /Dismiss/i }));
		expect(getNotices()).toHaveLength(1);
		await expect.element(screen.getByText('Preview-only notice for Jane Doe.')).toBeVisible();
	});

	it('role and aria-live match in store and preview modes', async () => {
		showNotice({ tone: 'ok', label: 'Saved', message: 'Store ok for Acme Cloud.' });
		const storeScreen = await render(NoticeRegion, {}, { wrapper: StudioLangHost });
		const storeLive = storeScreen.container
			.querySelector('.notice-region')
			?.getAttribute('aria-live');
		const storeRole = storeScreen.container.querySelector('[data-tone="ok"]')?.getAttribute('role');
		storeScreen.unmount();

		const previewScreen = await render(
			NoticeRegion,
			{ previewItems: previewOk },
			{ wrapper: StudioLangHost }
		);
		const previewLive = previewScreen.container
			.querySelector('.notice-region')
			?.getAttribute('aria-live');
		const previewRole = previewScreen.container
			.querySelector('[data-tone="ok"]')
			?.getAttribute('role');

		expect(storeLive).toBe('polite');
		expect(previewLive).toBe(storeLive);
		expect(storeRole).toBe('status');
		expect(previewRole).toBe(storeRole);

		resetNotices();
		showNotice(storeFail);
		const storeFailScreen = await render(NoticeRegion, {}, { wrapper: StudioLangHost });
		const storeFailRole = storeFailScreen.container
			.querySelector('[data-tone="fail"]')
			?.getAttribute('role');
		storeFailScreen.unmount();

		const previewFailScreen = await render(
			NoticeRegion,
			{ previewItems: previewFail },
			{ wrapper: StudioLangHost }
		);
		const previewFailRole = previewFailScreen.container
			.querySelector('[data-tone="fail"]')
			?.getAttribute('role');
		expect(storeFailRole).toBe('alert');
		expect(previewFailRole).toBe(storeFailRole);
	});

	it('fail notices wrap long paths and use the error container', async () => {
		const longPath = '/home/jane/.local/share/cursor/agent/bin/agent-linux-x64';
		const screen = await render(
			NoticeRegion,
			{
				previewItems: [
					{
						id: 7,
						tone: 'fail',
						label: 'Issue',
						message: `Could not spawn ${longPath}`
					}
				]
			},
			{ wrapper: StudioLangHost }
		);
		const notice = screen.container.querySelector('[data-tone="fail"]') as HTMLElement;
		const message = screen.container.querySelector('.notice__message') as HTMLElement;
		expect(notice).not.toBeNull();
		expect(message).not.toBeNull();
		expect(notice.querySelector('.error-card__icon')).not.toBeNull();
		expect(getComputedStyle(message).overflowWrap).toBe('anywhere');
		expect(getComputedStyle(notice).backgroundColor).toBe('rgb(255, 218, 214)');
		expect(getComputedStyle(notice).color).toBe('rgb(147, 0, 10)');
		await expect.element(screen.getByText(`Could not spawn ${longPath}`)).toBeVisible();
	});

	it('re-renders an already-shown notice when the studio language toggles', async () => {
		showNotice({
			tone: 'ok',
			label: studioCopy('en').updated,
			message: studioCopy('en').profile.profileSaved,
			persist: true,
			localize: (c) => ({ label: c.updated, message: c.profile.profileSaved })
		});

		const screen = await render(StudioNoticeHost);
		await expect.element(screen.getByText('Profile saved.')).toBeVisible();
		await expect.element(screen.getByText('Updated')).toBeVisible();

		await userEvent.click(screen.getByRole('button', { name: 'PT' }));
		await expect.element(screen.getByText('Perfil salvo.')).toBeVisible();
		await expect.element(screen.getByText('Atualizado')).toBeVisible();
		expect(screen.container.textContent).not.toContain('Profile saved.');
	});
});
