<script lang="ts">
	import BrandMark from './BrandMark.svelte';

	type Props = {
		size?: 'sm' | 'md' | 'lg' | 'hero';
		showWordmark?: boolean;
		class?: string;
	};

	let { size = 'md', showWordmark = true, class: className = '' }: Props = $props();

	const word = {
		sm: 'text-lg',
		md: 'text-xl',
		lg: 'text-3xl',
		hero: 'text-5xl sm:text-6xl'
	};
</script>

<span class="inline-flex items-center gap-3 text-accent {className}" aria-label="Intro">
	<BrandMark {size} />
	{#if showWordmark}
		<span class="font-display font-semibold tracking-tight {word[size]}">Intro</span>
	{/if}
</span>
