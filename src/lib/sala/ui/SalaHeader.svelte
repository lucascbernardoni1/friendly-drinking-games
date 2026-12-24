<script lang="ts">
	import type { Snippet } from 'svelte';
	import GameHeader from '#lib/components/GameHeader.svelte';
	import type { AccentColor } from '#lib/types.ts';
	import type { SalaSession } from '../session.svelte.ts';
	import SalaEscolherJogo from './SalaEscolherJogo.svelte';

	// Cabeçalho dos jogos de sala: voltar sai da sala. O anfitrião sempre confirma, e pode trocar de jogo dali.
	interface Props {
		session: SalaSession<unknown>;
		title: string;
		color: AccentColor;
		/** Está jogando: quem não é anfitrião também confirma antes de sair. */
		confirmLeave: boolean;
		/** O que acontece com quem sai no meio da partida. */
		leaveText: string;
		children?: Snippet;
	}

	let { session, title, color, confirmLeave, leaveText, children }: Props = $props();

	const playing = $derived(session.snapshot?.stage === 'playing');
	const hostText = $derived(
		`Não é necessário voltar ao menu para trocar de jogo.${confirmLeave ? ` ${leaveText}` : ''}`
	);
</script>

<GameHeader
	{title}
	{color}
	confirmLeave={session.isHost || confirmLeave}
	leaveTitle={session.isHost ? 'Tem certeza que deseja sair?' : 'Sair da sala?'}
	leaveText={session.isHost ? hostText : leaveText}
	leaveAlternative={session.isHost
		? { label: playing ? 'Encerrar e trocar de jogo' : 'Trocar de jogo', run: () => session.pickGame() }
		: undefined}
	onleave={() => session.leave()}
	{children}
/>
<SalaEscolherJogo {session} />
