<script lang="ts">
	import { onMount } from 'svelte';
	import { getGame } from '#lib/games/index.ts';
	import SePassouLocal from '#lib/games/se-passou/SePassouLocal.svelte';
	import SePassouSala from '#lib/games/se-passou/SePassouSala.svelte';
	import { STARTING_LIVES } from '#lib/games/se-passou/rules.ts';
	import { MATCH_KEY, parseMatch, readItem } from '#lib/games/se-passou/storage.ts';
	import { pageTitle } from '#lib/site.ts';

	const info = getGame('se-passou');

	/** Sala (cada um no seu celular) ou um celular só, com a galera em volta. */
	let mode = $state<'sala' | 'local'>('sala');

	// Recarregou no meio de uma partida de um celular só: volta para ela. Link de sala tem prioridade.
	onMount(() => {
		if (location.hash.length > 1) return;
		if (parseMatch(readItem(() => sessionStorage, MATCH_KEY), STARTING_LIVES)) mode = 'local';
	});
</script>

<svelte:head>
	<title>{pageTitle(info.name)}</title>
</svelte:head>

{#if mode === 'local'}
	<SePassouLocal />
{:else}
	<SePassouSala onlocal={() => (mode = 'local')} />
{/if}
