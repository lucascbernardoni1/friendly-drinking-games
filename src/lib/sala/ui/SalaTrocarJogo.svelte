<script lang="ts">
	import Button from '#lib/components/Button.svelte';
	import type { SalaSession } from '../session.svelte.ts';

	interface Props {
		session: SalaSession<unknown>;
	}

	let { session }: Props = $props();
</script>

{#if session.isHost && session.snapshot !== null && session.snapshot.stage !== 'playing'}
	<Button block variant="white" onclick={() => session.pickGame()}>Trocar de jogo</Button>
{/if}
