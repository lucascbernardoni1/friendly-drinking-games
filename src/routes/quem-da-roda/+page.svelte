<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import Button from '#lib/components/Button.svelte';
	import Card from '#lib/components/Card.svelte';
	import Chip from '#lib/components/Chip.svelte';
	import FinalScoreboard from '#lib/components/FinalScoreboard.svelte';
	import Lives from '#lib/components/Lives.svelte';
	import { getGame } from '#lib/games/index.ts';
	import {
		DEFAULT_LEVEL,
		LEVEL_FILTERS,
		STARTING_LIVES,
		levelLabel,
		scoreEntries
	} from '#lib/games/quem-da-roda/rules.ts';
	import type {
		QuemDaRodaAction,
		QuemDaRodaFilter,
		QuemDaRodaPlayer,
		QuemDaRodaSettings,
		QuemDaRodaView
	} from '#lib/games/quem-da-roda/types.ts';
	import type { MemberView } from '#lib/sala/protocol.ts';
	import { SalaSession } from '#lib/sala/session.svelte.ts';
	import SalaAguardando from '#lib/sala/ui/SalaAguardando.svelte';
	import SalaAnfitriaoFora from '#lib/sala/ui/SalaAnfitriaoFora.svelte';
	import SalaAviso from '#lib/sala/ui/SalaAviso.svelte';
	import SalaEntrada from '#lib/sala/ui/SalaEntrada.svelte';
	import SalaEspera from '#lib/sala/ui/SalaEspera.svelte';
	import SalaHeader from '#lib/sala/ui/SalaHeader.svelte';
	import SalaMembros from '#lib/sala/ui/SalaMembros.svelte';
	import SalaTrocarJogo from '#lib/sala/ui/SalaTrocarJogo.svelte';
	import { pageTitle } from '#lib/site.ts';
	import type { ScoreEntry } from '#lib/types.ts';
	import { joinNames } from '#lib/utils/format.ts';
	import { askConfirm } from '#lib/utils/confirm.svelte.ts';
	import { screenIn, screenOut, settleTaps } from '#lib/utils/motion.ts';

	const info = getGame('quem-da-roda');
	const ROUTE = resolve('quem-da-roda/');

	/** Ação do jogo sem o turn, que vem da pergunta na tela. */
	type Move = {
		[K in QuemDaRodaAction['type']]: Omit<Extract<QuemDaRodaAction, { type: K }>, 'turn'>;
	}[QuemDaRodaAction['type']];

	const session = new SalaSession<QuemDaRodaView>({
		gameId: 'quem-da-roda',
		route: ROUTE,
		minPlayers: info.minPlayers
	});

	const snapshot = $derived(session.snapshot);
	const view = $derived(session.view);
	const isHost = $derived(session.isHost);
	const hostName = $derived(session.hostName);
	const me = $derived(session.me);
	const memberCount = $derived(snapshot?.members.length ?? 0);

	const settings = $derived<QuemDaRodaSettings>(
		(snapshot?.settings as QuemDaRodaSettings | undefined) ?? { level: DEFAULT_LEVEL }
	);

	const screen = $derived.by(() => {
		if (session.screen === 'jogo' && view) {
			return view.phase === 'voting' ? 'votacao' : view.phase === 'revealed' ? 'revelacao' : 'fim';
		}
		return session.screen;
	});

	const screenKey = $derived(
		(screen === 'votacao' || screen === 'revelacao') && view
			? `${screen}-${view.round}-${view.prompt.id}`
			: screen
	);

	// Escolha temporária antes de tocar em "Confirmar voto": zera ao trocar de pergunta/rodada.
	const turnKey = $derived(view ? `${view.round}-${view.turn}` : null);
	let pickDraft = $state.raw<{ key: string; targetId: string | null }>({ key: '', targetId: null });
	const selectedTarget = $derived(pickDraft.key === turnKey ? pickDraft.targetId : null);

	const activePlayers = $derived(view?.players.filter((p) => !p.left) ?? []);
	const alivePlayers = $derived(activePlayers.filter((p) => p.lives > 0));
	const missing = $derived(activePlayers.filter((p) => !p.voted));
	const leftPlayers = $derived(view?.players.filter((p) => p.left) ?? []);
	const myPlayer = $derived(view?.players.find((p) => p.id === me?.id) ?? null);
	const myVoteTargetName = $derived(
		view?.myVote ? (view.players.find((p) => p.id === view.myVote)?.name ?? '') : ''
	);

	const finalEntries = $derived<ScoreEntry[]>(view ? scoreEntries(view.players) : []);

	onMount(() => session.mount());

	function setLevel(level: QuemDaRodaFilter) {
		if (!isHost || level === settings.level) return;
		session.sendRoom({ t: 'settings', settings: { level } });
	}

	function start() {
		session.start(settings);
	}

	function act(move: Move) {
		if (!view) return;
		session.send({ ...move, turn: view.turn });
	}

	function pickTarget(targetId: string) {
		if (!turnKey) return;
		pickDraft = { key: turnKey, targetId };
	}

	function confirmVote() {
		if (!selectedTarget || session.client?.status !== 'open') return;
		act({ type: 'vote', targetId: selectedTarget });
	}

	async function revealNow() {
		const missingAlive = missing.filter((p) => p.lives > 0).map((p) => p.name);
		const text =
			missing.length === activePlayers.length
				? 'Ninguém votou, então ninguém perde vida.'
				: missingAlive.length > 0
					? `${joinNames(missingAlive)} não ${missingAlive.length === 1 ? 'votou e perde' : 'votaram e perdem'} 1 vida.`
					: 'Ainda falta gente do júri.';
		const ok = await askConfirm({
			title: 'Revelar agora?',
			text,
			accept: 'Revelar',
			key: () => `${view?.turn}/${view?.phase}`
		});
		if (ok) act({ type: 'reveal' });
	}

	async function skipPrompt() {
		const someoneVoted = activePlayers.some((p) => p.voted);
		if (
			!someoneVoted ||
			(await askConfirm({
				title: 'Pular essa pergunta?',
				text: 'Os votos dessa rodada somem.',
				accept: 'Pular',
				key: () => `${view?.turn}/${view?.phase}`
			}))
		) {
			act({ type: 'skip' });
		}
	}

	function finish() {
		void session.confirmFinish();
	}

	function removeMember(member: Pick<MemberView, 'id' | 'name'>) {
		session.removeMember(member);
	}

	function levelHint(level: QuemDaRodaFilter): string {
		if (level === 'leve') return 'Só perguntas leves e engraçadas pra qualquer roda.';
		if (level === 'picante') return 'Só perguntas de rolê, fofoca e zoeira entre amigos.';
		return 'Mistura perguntas leves e picantes na mesma partida.';
	}

	function finalPlayer(entry: ScoreEntry): QuemDaRodaPlayer | undefined {
		return view?.players.find((p) => p.name === entry.name);
	}

	function voteCountText(count: number): string {
		return count === 1 ? '1 voto' : `${count} votos`;
	}
</script>

<svelte:head>
	<title>{pageTitle(info.name)}</title>
</svelte:head>

<SalaHeader
	{session}
	title={info.name}
	color={info.color}
	confirmLeave={snapshot?.stage === 'playing' && me !== null}
	leaveText="Na partida, isso conta como desistência."
>
	{#if session.client?.status === 'reconnecting'}
		<Chip color="orange">Reconectando…</Chip>
	{:else if view && snapshot?.stage === 'playing'}
		<Chip>Rodada {view.round}</Chip>
	{/if}
</SalaHeader>

{#snippet promptCard(v: QuemDaRodaView)}
	<Card>
		<div class="meta">
			<Chip color={v.prompt.level === 'picante' ? 'pink' : 'cyan'}>{levelLabel(v.prompt.level)}</Chip>
			{#if v.restarted}
				<Chip color="orange">Recomeçou do zero</Chip>
			{/if}
		</div>
		<h2 class="question">{v.prompt.text}</h2>
	</Card>
{/snippet}

{#snippet levelPicker()}
	<Card>
		<p class="label">Clima das perguntas</p>
		<div class="level-options" role="radiogroup" aria-label="Clima das perguntas">
			{#each LEVEL_FILTERS as option (option)}
				<button
					type="button"
					class={['level-btn', { selected: settings.level === option }]}
					role="radio"
					aria-checked={settings.level === option}
					onclick={() => setLevel(option)}
				>
					{levelLabel(option)}
				</button>
			{/each}
		</div>
		<p class="hint">{levelHint(settings.level)}</p>
	</Card>
{/snippet}

{#snippet startButton(text: string)}
	<Button block disabled={memberCount < info.minPlayers} onclick={start}>{text}</Button>
	{#if memberCount < info.minPlayers}
		<p class="hint">Precisa de pelo menos {info.minPlayers} pessoas. Mande o link pra galera.</p>
	{/if}
{/snippet}

{#snippet finalScore(entry: ScoreEntry)}
	{@const player = finalPlayer(entry)}
	{#if player && player.eliminatedRound === null}
		<Lives lives={player.lives} />
	{:else if player}
		{player.left ? 'desistiu' : 'saiu'} na rodada {player.eliminatedRound}
	{/if}
{/snippet}

<div class="stage">
	{#key screenKey}
		<div class="screen" in:screenIn out:screenOut {@attach settleTaps}>
			{#if screen === 'inicio' || screen === 'codigo' || screen === 'nome' || screen === 'conectando' || screen === 'erro'}
				<SalaEntrada {session}>
					{#snippet intro()}
						<Card color={info.color} padding="xl">
							<p class="lead">
								Todo mundo aponta alguém da sala em segredo. Quem votar fora da maioria perde 1 vida — e quem
								zerar continua votando no júri.
							</p>
						</Card>
					{/snippet}
				</SalaEntrada>
			{:else if screen === 'espera'}
				<SalaEspera {session}>
					{#snippet actions()}
						{#if isHost}
							{@render levelPicker()}
							{@render startButton('Começar')}
						{:else}
							<Card padding="md">
								<p class="label">Clima</p>
								<p class="strong">{levelLabel(settings.level)}</p>
								<p class="hint">{levelHint(settings.level)}</p>
							</Card>
							<p class="lead">Esperando {hostName} começar.</p>
						{/if}
					{/snippet}
				</SalaEspera>
			{:else if screen === 'aguardando'}
				<SalaAguardando {session} text="Partida em andamento. Você entra na próxima." />
			{:else if screen === 'votacao' && view}
				<section class="flow">
					<SalaAnfitriaoFora {session} />
					{@render promptCard(view)}

					{#if !view.isPlayer}
						<Card color="blue" padding="md">
							<p class="strong">Você tá só assistindo esta partida.</p>
						</Card>
					{:else}
						{#if myPlayer && myPlayer.lives === 0}
							<Card color="blue" padding="md">
								<p class="strong">Você tá no júri! Seu voto ainda conta pra decidir a maioria.</p>
							</Card>
						{/if}

						{#if view.myVote !== null}
							<Card color="teal" padding="md">
								<p class="strong">Você apontou {myVoteTargetName}. Agora é esperar a galera.</p>
							</Card>
						{:else}
							<section class="block" aria-labelledby="pick-title">
								<h3 id="pick-title">Quem você aponta?</h3>
								<p class="hint">Vale votar em si mesmo. Votos aparecem abertos na revelação.</p>
								<ul class="options" role="radiogroup" aria-labelledby="pick-title">
									{#each activePlayers as target (target.id)}
										{@const picked = selectedTarget === target.id}
										<li>
											<button
												type="button"
												class={['pick-btn', { selected: picked }]}
												role="radio"
												aria-checked={picked}
												onclick={() => pickTarget(target.id)}
											>
												<span class="pick-name">
													<span>{target.name}</span>
													{#if target.id === me?.id}<Chip color="blue">você</Chip>{/if}
												</span>
												{#if target.lives > 0}
													<Lives lives={target.lives} max={STARTING_LIVES} />
												{:else}
													<Chip>júri</Chip>
												{/if}
											</button>
										</li>
									{/each}
								</ul>
							</section>
							<div class="footer">
								<Button
									block
									disabled={!selectedTarget || session.client?.status !== 'open'}
									onclick={confirmVote}
								>
									Confirmar voto
								</Button>
							</div>
						{/if}
					{/if}

					<section class="block" aria-labelledby="voted-title">
						<h3 id="voted-title">Já votaram ({activePlayers.length - missing.length}/{activePlayers.length})</h3>
						<ul class="rows">
							{#each activePlayers as player (player.id)}
								<li class="row">
									<span class="status" aria-hidden="true">{player.voted ? '✓' : '…'}</span>
									<span class="name">{player.name}</span>
									<span class="visually-hidden">{player.voted ? 'já votou' : 'ainda não votou'}</span>
									{#if player.lives > 0}
										<Lives lives={player.lives} max={STARTING_LIVES} />
									{:else}
										<Chip>júri</Chip>
									{/if}
									{#if isHost && player.id !== snapshot?.me}
										<Button variant="white" onclick={() => removeMember(player)}>Tirar</Button>
									{/if}
								</li>
							{/each}
						</ul>
						{#if leftPlayers.length > 0}
							<p class="hint">Saíram: {joinNames(leftPlayers.map((p) => p.name))}</p>
						{/if}
					</section>

					<SalaAviso {session} />
					{#if isHost}
						<div class="actions">
							{#if missing.length > 0}
								<Button block variant="yellow" onclick={revealNow}>Revelar agora</Button>
							{/if}
							<Button block variant="white" onclick={skipPrompt}>Pular pergunta</Button>
							<Button block variant="white" onclick={finish}>Encerrar partida</Button>
						</div>
					{/if}
				</section>
			{:else if screen === 'revelacao' && view && view.result}
				{@const result = view.result}
				{@const winners = result.tallies.filter((t) => t.isMajority)}
				{@const loserSet = new Set(result.losers)}
				<section class="flow">
					<SalaAnfitriaoFora {session} />
					{@render promptCard(view)}

					{#if winners.length === 1 && winners[0]}
						<Card color="yellow">
							<p class="label">A maioria apontou</p>
							<p class="big">{winners[0].targetName}</p>
							<p class="strong">{voteCountText(winners[0].voterIds.length)}</p>
						</Card>
					{:else if winners.length > 1 && winners[0]}
						<Card color="yellow">
							<p class="label">Empate no topo</p>
							<p class="big">{joinNames(winners.map((w) => w.targetName))}</p>
							<p class="strong">{voteCountText(winners[0].voterIds.length)} cada</p>
						</Card>
					{:else}
						<Card color="yellow" padding="md">
							<p class="strong">Ninguém votou nessa rodada.</p>
						</Card>
					{/if}

					{#if result.tallies.length > 0}
						<section class="block" aria-labelledby="tallies-title">
							<h3 id="tallies-title">Quem votou em quem</h3>
							<ol class="rows">
								{#each result.tallies as tally (tally.targetId)}
									<Card as="li" color={tally.isMajority ? 'teal' : 'white'} padding="md">
										<div class="tally-head">
											<span class="tally-name">{tally.targetName}</span>
											<div class="meta">
												{#if tally.isMajority}<Chip color="white">maioria</Chip>{/if}
												<span class="tally-count">{voteCountText(tally.voterIds.length)}</span>
											</div>
										</div>
										<div class="meta">
											{#each tally.voterNames as voterName, i (tally.voterIds[i])}
												{@const voterId = tally.voterIds[i]}
												<Chip color={voterId && loserSet.has(voterId) ? 'orange' : 'white'}>
													{voterName}
												</Chip>
											{/each}
										</div>
									</Card>
								{/each}
							</ol>
							{#if result.missingNames.length > 0}
								<p class="hint">Não votou: {joinNames(result.missingNames)}</p>
							{/if}
						</section>
					{/if}

					{#if result.losers.length === 0}
						<Card color="yellow" padding="md">
							<p class="strong">Ninguém perde vida nessa rodada.</p>
						</Card>
					{:else}
						<section class="block" aria-labelledby="losers-title">
							<h3 id="losers-title">Fora da maioria (−1 vida)</h3>
							<ul class="rows">
								{#each result.losers as loserId (loserId)}
									{@const player = view.players.find((p) => p.id === loserId)}
									{#if player}
										<Card as="li" color={player.lives === 0 ? 'orange' : 'yellow'} padding="md">
											<div class="loser-row">
												<div class="loser-info">
													<p class="strong">{player.name}</p>
													<p class="loser-detail">
														{#if player.lives === 0}
															Zerou! Agora vota no júri.
														{:else}
															{player.lives === 1 ? 'Resta 1 vida.' : `Restam ${player.lives} vidas.`}
														{/if}
													</p>
												</div>
												<Lives lives={player.lives} max={STARTING_LIVES} />
											</div>
										</Card>
									{/if}
								{/each}
							</ul>
						</section>
					{/if}

					<SalaAviso {session} />
					{#if isHost}
						<div class="footer">
							<Button block onclick={() => act({ type: 'next' })}>
								{alivePlayers.length <= 1 ? 'Ver quem ganhou' : 'Próxima pergunta'}
							</Button>
						</div>
						<Button block variant="white" onclick={finish}>Encerrar partida</Button>
					{:else}
						<p class="lead">Esperando {hostName} seguir.</p>
					{/if}
				</section>
			{:else if screen === 'fim' && view}
				<section class="flow">
					<SalaAnfitriaoFora {session} />
					<FinalScoreboard entries={finalEntries} score={finalScore} me={me?.name} />
					<SalaAviso {session} />
					{#if isHost}
						{@render levelPicker()}
						{@render startButton('Jogar de novo')}
						<SalaTrocarJogo {session} />
					{:else}
						<p class="lead">Esperando {hostName} começar outra.</p>
					{/if}
					<SalaMembros {session} />
				</section>
			{/if}
		</div>
	{/key}
</div>

<style>
	.screen,
	.flow {
		display: flex;
		flex-direction: column;
		gap: var(--space-5);
	}

	.actions {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
	}

	.label {
		font-size: var(--text-sm);
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.06em;
	}

	.lead {
		font-size: var(--text-lg);
		font-weight: 500;
	}

	.big {
		font-size: var(--text-2xl);
		font-weight: 700;
		line-height: 1.1;
		overflow-wrap: anywhere;
	}

	.strong {
		font-weight: 700;
	}

	.hint {
		color: var(--ink-soft);
		font-size: var(--text-sm);
	}

	h3 {
		font-size: var(--text-lg);
	}

	.meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
	}

	.question {
		font-size: var(--text-xl);
		line-height: 1.2;
	}

	.level-options {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: var(--space-2);
	}

	.level-btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-height: var(--tap-size);
		padding: var(--space-2);
		background: var(--white);
		border: var(--border);
		border-radius: var(--radius);
		box-shadow: var(--shadow-sm);
		font-size: var(--text-sm);
		font-weight: 700;
		cursor: pointer;
	}

	.level-btn.selected {
		background: var(--yellow);
	}

	.block {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-3);
	}

	.options,
	.rows {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.pick-btn {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		width: 100%;
		min-height: var(--tap-size);
		padding: var(--space-2) var(--space-4);
		background: var(--white);
		border: var(--border);
		border-radius: var(--radius);
		box-shadow: var(--shadow-sm);
		text-align: left;
		font-weight: 700;
		cursor: pointer;
	}

	.pick-btn.selected {
		background: var(--yellow);
	}

	.pick-name {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}

	@media (prefers-reduced-motion: no-preference) {
		.level-btn,
		.pick-btn {
			transition:
				transform 80ms ease,
				box-shadow 80ms ease;
		}

		@media (hover: hover) {
			.level-btn:hover,
			.pick-btn:hover {
				transform: translate(-1px, -1px);
				box-shadow: var(--shadow-md);
			}
		}

		.level-btn:active,
		.pick-btn:active {
			transform: translate(2px, 2px);
			box-shadow: none;
		}
	}

	.row {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-height: var(--tap-size);
		padding: var(--space-2) var(--space-4);
		background: var(--white);
		border: var(--border);
		border-radius: var(--radius);
	}

	.name {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		font-weight: 500;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.status {
		width: 1.25rem;
		font-weight: 700;
		text-align: center;
	}

	.tally-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
	}

	.tally-name {
		font-size: var(--text-lg);
		font-weight: 700;
		overflow-wrap: anywhere;
	}

	.tally-count {
		font-size: var(--text-sm);
		font-weight: 700;
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}

	.loser-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
	}

	.loser-info {
		display: flex;
		flex-direction: column;
		gap: 0.1rem;
		min-width: 0;
	}

	.loser-detail {
		font-size: var(--text-sm);
		font-weight: 500;
	}

	.footer {
		position: sticky;
		bottom: max(var(--space-4), env(safe-area-inset-bottom));
	}
</style>
