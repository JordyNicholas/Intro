<script lang="ts">
	type Props = {
		class?: string;
		size?: 'sm' | 'md' | 'lg' | 'hero';
	};

	let { class: className = '', size = 'md' }: Props = $props();

	const sizes = {
		sm: 'h-5 w-5',
		md: 'h-7 w-7',
		lg: 'h-10 w-10',
		hero: 'h-14 w-14 sm:h-16 sm:w-16'
	};
</script>

<svg
	class="text-accent {sizes[size]} {className}"
	viewBox="0 0 32 32"
	fill="none"
	xmlns="http://www.w3.org/2000/svg"
	aria-hidden="true"
>
	<!-- Opening line / doorway — first stroke of a letter -->
	<path
		class="motion-mark"
		d="M7 26 V8.5 C7 7.1 8.1 6 9.5 6 H22.5"
		stroke="currentColor"
		stroke-width="2.25"
		stroke-linecap="round"
		stroke-linejoin="round"
	/>
	<path
		d="M7 26 H25"
		stroke="currentColor"
		stroke-width="2.25"
		stroke-linecap="round"
		opacity="0.45"
	/>
</svg>
