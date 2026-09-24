<script lang="ts">
	let { label = 'Working…' }: { label?: string } = $props();
</script>

<div class="busy-bar motion-indicator" role="progressbar" aria-valuetext={label}></div>
