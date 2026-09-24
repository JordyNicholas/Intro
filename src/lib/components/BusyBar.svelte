<script lang="ts">
	let { label = 'Working…' }: { label?: string } = $props();
</script>

<div class="busy-bar" role="progressbar" aria-valuetext={label}></div>
