<script lang="ts">
	import { Tabs } from 'bits-ui';

	let tab = $state('one');
</script>

<Tabs.Root bind:value={tab} class="w-full max-w-lg">
	<Tabs.List
		class="flex border-b border-outline-variant"
		aria-label="Seções do harness"
		data-testid="tabs-list"
	>
		<Tabs.Trigger
			value="one"
			class="min-h-12 flex-1 border-0 bg-surface px-3 font-sans text-sm font-medium text-on-surface data-[state=active]:border-b-2 data-[state=active]:border-primary data-[state=active]:text-on-surface"
			data-testid="tab-one"
		>
			Um
		</Tabs.Trigger>
		<Tabs.Trigger
			value="two"
			class="min-h-12 flex-1 border-0 bg-surface px-3 font-sans text-sm font-medium text-on-surface data-[state=active]:border-b-2 data-[state=active]:border-primary data-[state=active]:text-on-surface"
			data-testid="tab-two"
		>
			Dois
		</Tabs.Trigger>
	</Tabs.List>
	<Tabs.Content value="one" class="p-4 font-sans text-on-surface" data-testid="tabpanel-one">
		Painel um — conteúdo do harness.
	</Tabs.Content>
	<Tabs.Content value="two" class="p-4 font-sans text-on-surface" data-testid="tabpanel-two">
		Painel dois — conteúdo do harness.
	</Tabs.Content>
</Tabs.Root>
