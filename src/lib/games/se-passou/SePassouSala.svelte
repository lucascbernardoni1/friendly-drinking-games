<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import Button from '#lib/components/Button.svelte';
	import Card from '#lib/components/Card.svelte';
	import CategoryCard from '#lib/components/CategoryCard.svelte';
	import Chip from '#lib/components/Chip.svelte';
	import FinalScoreboard from '#lib/components/FinalScoreboard.svelte';
	import GameHeader from '#lib/components/GameHeader.svelte';
	import Lives from '#lib/components/Lives.svelte';
	import { getGame } from '#lib/games/index.ts';
	import { SalaSession } from '#lib/sala/session.svelte.ts';
	import SalaAguardando from '#lib/sala/ui/SalaAguardando.svelte';
	import SalaAnfitriaoFora from '#lib/sala/ui/SalaAnfitriaoFora.svelte';
	import SalaAviso from '#lib/sala/ui/SalaAviso.svelte';
	import SalaEntrada from '#lib/sala/ui/SalaEntrada.svelte';
	import SalaEspera from '#lib/sala/ui/SalaEspera.svelte';
	import SalaMembros from '#lib/sala/ui/SalaMembros.svelte';
	import SalaTrocarJogo from '#lib/sala/ui/SalaTrocarJogo.svelte';
	import type { ScoreEntry } from '#lib/types.ts';
	import { formatAsOf } from '#lib/utils/format.ts';
	import { screenIn, screenOut, settleTaps } from '#lib/utils/motion.ts';
	import { readItem, writeItem } from '#lib/utils/storage.ts';
	import { STARTING_LIVES, formatAnswer, scoreEntries } from './rules.ts';
	import { HISTORY_KEY, serializeHistory } from './storage.ts';
	import type { SePassouSalaAction, SePassouSalaView } from './types.ts';

	interface Props {
		/** Trocar para o modo de um celular só. */
		onlocal: () => void;
	}

	let { onlocal }: Props = $props();

	const info = getGame('se-passou');
	// Os getters só são chamados no navegador (ações e onMount), nunca no prerender.
	const local = () => localStorage;

	/** Ação do jogo sem o turn, que vem da pergunta na tela. */
	type Move = {
		[K in SePassouSalaAction['type']]: Omit<Extract<SePassouSalaAction, { type: K }>, 'turn'>;
	}[SePassouSalaAction['type']];

	const session = new SalaSession<SePassouSalaView>({
		gameId: 'se-passou',
		route: resolve('se-passou/'),
		minPlayers: info.minPlayers,
		initialCarry: savedHistory
	});

	const snapshot = $derived(session.snapshot);
	const view = $derived(session.view);
	const isHost = $derived(session.isHost);
	const hostName = $derived(session.hostName);
	const me = $derived(session.me);

	/** Uma tela por fase e por pergunta: o settleTaps segura o segundo toque de um toque duplo. */
	const screenKey = $derived(
		session.screen === 'jogo' && view ? `jogo-${view.turn}-${view.phase}` : session.screen
	);

	const alive = $derived(view?.players.filter((p) => p.lives > 0) ?? []);
	const canCall = $derived(alive.some((p) => p.id === me?.id));
	const caller = $derived(view?.players.find((p) => p.id === view.calledBy));
	const loser = $derived(view?.players.find((p) => p.id === view.loserId));

	/** Escolha do anfitrião, presa à pergunta em que foi feita. */
	let picked = $state<{ turn: number; id: string } | null>(null);
	/** Some se a pergunta mudou ou se a pessoa saiu da sala antes de confirmar. */
	const selected = $derived(
		picked !== null && picked.turn === view?.turn ? alive.find((p) => p.id === picked?.id) : undefined
	);

	const finalEntries = $derived<ScoreEntry[]>(view ? scoreEntries(view.players) : []);

	onMount(() => session.mount());

	// O anfitrião guarda o histórico de perguntas no aparelho, junto com o do modo de um celular só.
	$effect(() => {
		const history = view?.history;
		if (history) writeItem(local, HISTORY_KEY, serializeHistory(history));
	});

	/** Histórico salvo neste aparelho, se houver; o servidor confere o conteúdo. */
	function savedHistory(): unknown {
		const raw = readItem(local, HISTORY_KEY);
		if (raw === null) return null;
		try {
			const data: unknown = JSON.parse(raw);
			return typeof data === 'object' && data !== null ? data : null;
		} catch {
			return null;
		}
	}

	function act(move: Move) {
		if (view) session.send({ ...move, turn: view.turn });
	}

	function finish() {
		if (confirm('Encerrar a partida agora? O placar fica como está.')) session.sendRoom({ t: 'finish' });
	}

	function finalPlayer(entry: ScoreEntry) {
		return view?.players.find((p) => p.name === entry.name);
	}
</script>

<GameHeader
	title={info.name}
	color={info.color}
	confirmLeave={snapshot?.stage === 'playing' && me !== null}
	leaveMessage="Sair da sala? Na partida, isso conta como desistência."
	onleave={() => session.leave()}
>
	{#if session.client?.status === 'reconnecting'}
		<Chip color="orange">Reconectando…</Chip>
	{:else if view && snapshot?.stage === 'playing'}
		<Chip>Rodada {view.round}</Chip>
	{/if}
</GameHeader>

{#snippet finalScore(entry: ScoreEntry)}
	{@const player = finalPlayer(entry)}
	{#if player && player.eliminatedRound === null}
		<Lives lives={player.lives} />
	{:else if player}
		{player.left ? 'desistiu' : 'saiu'} na rodada {player.eliminatedRound}
	{/if}
{/snippet}

{#snippet questionCard(v: SePassouSalaView)}
	<CategoryCard theme={v.question.categoryTheme} name={v.question.categoryName}>
		{#snippet chips()}
			{#if v.question.asOf}
				<Chip>atualizado em {formatAsOf(v.question.asOf)}</Chip>
			{/if}
			{#if v.restarted}
				<Chip color="orange">Recomeçou do zero</Chip>
			{/if}
		{/snippet}
		<h2 class="question">{v.question.text}</h2>
	</CategoryCard>
{/snippet}

{#snippet livesList(v: SePassouSalaView, picking: boolean)}
	<section class="block" aria-labelledby="lives-title">
		<h3 id="lives-title">{picking ? 'Quem perde 1 vida?' : 'Vidas'}</h3>
		<ul class="rows">
			{#each v.players as player (player.id)}
				<li>
					{#if picking && player.lives > 0}
						<button
							type="button"
							class={['row', 'pickable', { selected: selected?.id === player.id }]}
							aria-pressed={selected?.id === player.id}
							onclick={() => (picked = { turn: v.turn, id: player.id })}
						>
							<span class="name">{player.name}</span>
							<span class="lives"><Lives lives={player.lives} max={STARTING_LIVES} /></span>
						</button>
					{:else}
						<div class={['row', { out: player.lives === 0 }]}>
							<span class="name">{player.name}</span>
							{#if player.lives === 0}
								<span class="status">{player.left ? 'saiu' : 'fora'}</span>
							{:else}
								<span class="lives"><Lives lives={player.lives} max={STARTING_LIVES} /></span>
								{#if isHost && player.id !== me?.id}
									<Button variant="white" aria-label="Tirar {player.name} da sala" onclick={() => session.removeMember(player)}>
										Tirar
									</Button>
								{/if}
							{/if}
						</div>
					{/if}
				</li>
			{/each}
		</ul>
	</section>
{/snippet}

<div class="stage">
	{#key screenKey}
		<div class="flow" in:screenIn out:screenOut {@attach settleTaps}>
			{#if session.screen === 'espera'}
				<SalaEspera {session} />
			{:else if session.screen === 'aguardando'}
				<SalaAguardando {session} text="Partida em andamento. Você entra na próxima." />
			{:else if session.screen === 'jogo' && view}
				<SalaAnfitriaoFora {session} />
				{@render questionCard(view)}

				{#if view.phase === 'question'}
					{#if canCall}
						<Button block onclick={() => act({ type: 'call' })}>Se passou!</Button>
						<p class="hint">Chutem em voz alta, cada um mais alto que o anterior. O toque mostra a resposta pra todo mundo.</p>
					{:else}
						<Card color="blue" padding="md">
							<p class="strong">Você tá fora. Assista aí.</p>
						</Card>
					{/if}
					{@render livesList(view, false)}
					<SalaAviso {session} />
					{#if isHost}
						<div class="actions">
							<Button block variant="white" onclick={() => act({ type: 'skip' })}>Pular pergunta</Button>
							<Button block variant="white" onclick={finish}>Encerrar partida</Button>
						</div>
					{/if}
				{:else}
					{#if view.answer !== null}
						<Card color="blue">
							<p class="label">Resposta</p>
							<p class="answer">{formatAnswer({ answer: view.answer, unit: view.question.unit })}</p>
							{#if caller}
								<p class="strong">{caller.name} falou que passou.</p>
							{/if}
						</Card>
					{/if}

					{#if view.phase === 'result'}
						<Card color={loser?.lives === 0 ? 'orange' : 'yellow'} role="status">
							<p class="verdict">
								{#if !loser}
									Ninguém perdeu vida.
								{:else if loser.lives === 0}
									{loser.name} tá fora!
								{:else}
									{loser.name} perdeu 1 vida. {loser.lives === 1 ? 'Resta 1.' : `Restam ${loser.lives}.`}
								{/if}
							</p>
						</Card>
					{/if}

					{@render livesList(view, isHost && view.phase === 'revealed')}
					<SalaAviso {session} />

					{#if !isHost}
						<p class="lead">
							{view.phase === 'revealed'
								? `Esperando ${hostName} decidir quem perde a vida.`
								: `Esperando ${hostName} seguir.`}
						</p>
					{:else if view.phase === 'revealed'}
						<div class="actions">
							<Button
								block
								disabled={!selected}
								onclick={() => selected && act({ type: 'lose', playerId: selected.id })}
							>
								{selected ? `Tirar 1 vida de ${selected.name}` : 'Escolha quem perde'}
							</Button>
							<Button block variant="white" onclick={() => act({ type: 'spare' })}>Ninguém perde</Button>
						</div>
					{:else}
						<div class="actions">
							<Button block onclick={() => act({ type: 'next' })}>
								{alive.length <= 1 ? 'Ver quem ganhou' : 'Próxima pergunta'}
							</Button>
							<Button block variant="white" onclick={finish}>Encerrar partida</Button>
						</div>
					{/if}
				{/if}
			{:else if session.screen === 'fim' && view}
				<SalaAnfitriaoFora {session} />
				<FinalScoreboard
					entries={finalEntries}
					score={finalScore}
					onplayagain={isHost ? () => session.start() : undefined}
				/>
				<SalaAviso {session} />
				<SalaTrocarJogo {session} />
				{#if !isHost}
					<p class="lead">Esperando {hostName} começar outra.</p>
				{/if}
				<SalaMembros {session} />
			{:else}
				<SalaEntrada {session}>
					{#snippet intro()}
						<Card color={info.color} padding="xl">
							<p class="lead">
								Todo mundo vê a pergunta e chuta em voz alta, sempre mais alto. Desconfiou? Toque em "Se
								passou!". Quem criou a sala decide quem perde a vida.
							</p>
						</Card>
					{/snippet}
					{#snippet extra()}
						<Button block variant="white" onclick={onlocal}>Jogar num celular só</Button>
					{/snippet}
				</SalaEntrada>
			{/if}
		</div>
	{/key}
</div>

<style>
	.flow {
		display: flex;
		flex-direction: column;
		gap: var(--space-5);
	}

	.block,
	.actions {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
	}

	.question,
	.verdict {
		font-size: var(--text-xl);
		font-weight: 700;
		overflow-wrap: anywhere;
	}

	h3 {
		font-size: var(--text-lg);
	}

	.label {
		font-size: var(--text-sm);
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.06em;
	}

	.answer {
		font-size: var(--text-2xl);
		font-weight: 700;
		line-height: 1.1;
		font-variant-numeric: tabular-nums;
		overflow-wrap: anywhere;
	}

	.strong {
		font-weight: 700;
		overflow-wrap: anywhere;
	}

	.lead {
		font-size: var(--text-lg);
		font-weight: 500;
	}

	.hint {
		color: var(--ink-soft);
		font-size: var(--text-sm);
	}

	.rows {
		display: grid;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	/* Linha [nome | copinhos]: estática, ou botão quando o anfitrião escolhe quem perde. */
	.row {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		width: 100%;
		min-height: var(--tap-size);
		padding: var(--space-2) var(--space-4);
		background: var(--white);
		border: var(--border);
		border-radius: var(--radius);
		color: var(--ink);
		font-size: var(--text-base);
		text-align: left;
	}

	.row.out {
		background: var(--bg);
		color: var(--ink-soft);
	}

	.name {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		font-weight: 500;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.lives {
		flex-shrink: 0;
		font-size: var(--text-lg);
	}

	.status {
		font-size: var(--text-sm);
		font-weight: 700;
	}

	/* Mesmo padrão do Button. */
	.pickable {
		box-shadow: var(--shadow-sm);
		cursor: pointer;
		touch-action: manipulation;
		transition:
			transform 120ms ease-out,
			box-shadow 120ms ease-out,
			background-color 150ms ease-out;
	}

	.pickable.selected {
		background: var(--yellow);
	}

	.pickable.selected .name {
		font-weight: 700;
	}

	@media (hover: hover) {
		.pickable:hover {
			box-shadow: var(--shadow-md);
		}
	}

	.pickable:active {
		box-shadow: none;
	}

	@media (prefers-reduced-motion: no-preference) and (hover: hover) {
		.pickable:hover {
			transform: translate(-1px, -1px);
		}
	}

	@media (prefers-reduced-motion: no-preference) {
		.pickable:active {
			transform: translate(2px, 2px);
		}
	}
</style>
