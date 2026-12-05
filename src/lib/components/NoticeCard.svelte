<script lang="ts">
	import ErrorGlyph from './ErrorGlyph.svelte';
	import { createHoverFocusGate } from '$lib/ux/hover-focus-gate';
	import { focusAfterNoticeDismiss } from '$lib/ux/notice-focus';
	import {
		dismissNotice,
		pauseNoticeTimer,
		resumeNoticeTimer,
		type NoticeItem
	} from '$lib/ux/notice';
	import type { studioCopy } from '$lib/ux/studio-copy';
	import { fade } from 'svelte/transition';
	import { prefersReducedMotion } from '$lib/ux/motion';

	let {
		item,
		copy,
		preview = false
	}: {
		item: NoticeItem;
		copy: ReturnType<typeof studioCopy>;
		preview?: boolean;
	} = $props();

	let interactionPaused = $state(false);
	let card = $state<HTMLDivElement>();
	const gate = createHoverFocusGate((paused) => {
		interactionPaused = paused;
		if (preview) return;
		if (paused) pauseNoticeTimer(item.id);
		else resumeNoticeTimer(item.id);
	});

	const text = $derived(
		item.localize ? item.localize(copy) : { label: item.label, message: item.message }
	);

	function retire() {
		if (card) card.inert = true;
	}

	function onDismiss() {
		if (preview) return;
		retire();
		focusAfterNoticeDismiss();
		dismissNotice(item.id);
	}
</script>

<div
	class="notice"
	bind:this={card}
	onoutrostart={retire}
	out:fade={{ duration: preview || prefersReducedMotion() ? 0 : 160 }}
	data-tone={item.tone}
	data-notice-paused={interactionPaused ? 'true' : 'false'}
	role={item.tone === 'fail' ? 'alert' : 'status'}
	onmouseenter={() => gate.mouseenter()}
	onmouseleave={() => gate.mouseleave()}
	onfocusin={() => gate.focusin()}
	onfocusout={(event) => gate.focusout(event)}
>
	{#if item.tone === 'fail'}
		<ErrorGlyph />
	{/if}
	<div class="notice__body">
		<span class="notice__label">{text.label}</span>
		<p class="notice__message">{text.message}</p>
	</div>
	<button type="button" class="notice__dismiss m3-state-layer" onclick={onDismiss}>
		{copy.dismiss}
	</button>
</div>
