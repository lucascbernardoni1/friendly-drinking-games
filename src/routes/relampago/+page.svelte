<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import Button from '#lib/components/Button.svelte';
	import Card from '#lib/components/Card.svelte';
	import Chip from '#lib/components/Chip.svelte';
	import FinalScoreboard from '#lib/components/FinalScoreboard.svelte';
	import Lives from '#lib/components/Lives.svelte';
	import TimerBar from '#lib/components/TimerBar.svelte';
	import { getGame } from '#lib/games/index.ts';
	import { countdownLabel } from '#lib/games/paleta/timeline.ts';
	import CronometroCego from '#lib/games/relampago/CronometroCego.svelte';
	import Metralhadora from '#lib/games/relampago/Metralhadora.svelte';
	import ProvaResultado from '#lib/games/relampago/ProvaResultado.svelte';
	import SinalVerde from '#lib/games/relampago/SinalVerde.svelte';
	import {
		cleanValue,
		CLOSE_GRACE_MS,
		formatResult,
		PROVAS,
		scoreEntries,
		STARTING_LIVES
	} from '#lib/games/relampago/rules.ts';
	import {
		closeDuty,
		NOTHING_SENT,
		phaseAt,
		provaEdges,
		recordClose,
		type CloseSent
	} from '#lib/games/relampago/timeline.ts';
	import type { RelampagoAction, RelampagoView } from '#lib/games/relampago/types.ts';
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
	import { screenIn, screenOut, settleTaps } from '#lib/utils/motion.ts';

	const info = getGame('relampago');
	const ROUTE = resolve('relampago/');
	/** Resultado que não apareceu na sala: o aparelho manda de novo depois disso. */
	const RESEND_MS = 2000;

	const session = new SalaSession<RelampagoView>({
		gameId: 'relampago',
		route: ROUTE,
		minPlayers: info.minPlayers
	});

	const snapshot = $derived(session.snapshot);
	const view = $derived(session.view);
	const isHost = $derived(session.isHost);
	const hostName = $derived(session.hostName);
	const prova = $derived(view?.prova ?? null);
	const edges = $derived(prova ? provaEdges(prova) : null);

	// Relógio: hora do servidor a cada quadro e a cada snapshot.
	let frames = $state(0);
	const now = $derived.by(() => {
		void frames;
		void session.snapshot;
		return session.client?.serverNow() ?? 0;
	});
	const point = $derived(view ? phaseAt(view, now) : null);

	$effect(() => {
		if (session.screen !== 'jogo') return;
		let frame = requestAnimationFrame(function loop() {
			frames += 1;
			doDuty();
			frame = requestAnimationFrame(loop);
		});
		return () => cancelAnimationFrame(frame);
	});

	/** Partida e prova: os números das provas se repetem em "Jogar de novo". */
	const provaKey = $derived(view && prova ? `${view.startedAt}-${prova.index}` : null);

	const myPlayer = $derived(view?.players.find((p) => p.id === view.me) ?? null);
	const playing = $derived(myPlayer !== null && !myPlayer.left && myPlayer.lives > 0);
	const alive = $derived(view?.players.filter((p) => !p.left && p.lives > 0) ?? []);
	const out = $derived(view?.players.filter((p) => p.lives === 0) ?? []);

	// O resultado que este aparelho mediu, até a sala confirmar (`view.mine`).
	let local = $state.raw<{ key: string; value: number | null; at: number } | null>(null);
	const mineLocal = $derived(local !== null && local.key === provaKey ? local : null);
	const mine = $derived(view?.mine ?? (mineLocal && { value: cleanValue(prova!.kind, mineLocal.value) ?? null }));
	const doneCount = $derived(alive.filter((p) => p.sent || (p.id === view?.me && mine !== null)).length);

	function onresult(value: number | null) {
		if (!provaKey || !prova || mineLocal) return;
		local = { key: provaKey, value, at: now };
		send({ type: 'result', prova: prova.index, value });
	}

	function send(action: RelampagoAction): boolean {
		return session.sendRoom({ t: 'game', action });
	}

	// O que o aparelho manda sozinho: o resultado que se perdeu na rede e o aviso para fechar a prova.
	let closeSent: CloseSent = NOTHING_SENT;
	function doDuty() {
		if (!view || !prova || !edges) return;
		if (mineLocal && !view.mine && now - mineLocal.at >= RESEND_MS && now <= edges.deadline + CLOSE_GRACE_MS) {
			if (send({ type: 'result', prova: prova.index, value: mineLocal.value })) local = { ...mineLocal, at: now };
		}
		if (closeDuty(view, now, closeSent) && send({ type: 'close', prova: prova.index })) {
			closeSent = recordClose(view, now);
		}
	}

	const step = $derived.by(() => {
		if (session.screen !== 'jogo' || !point) return null;
		if (point.phase === 'result' || point.phase === 'announce' || point.phase === 'end') return point.phase;
		// Na prova (e depois do prazo, até a Metralhadora mandar a contagem), quem joga e não mandou fica na prova.
		return playing && mine === null ? 'prova' : 'esperando';
	});

	const screen = $derived(step ?? session.screen);
	const screenKey = $derived(step && prova ? `${step}-${provaKey}` : screen);

	onMount(() => session.mount());

	function finish() {
		void session.confirmFinish();
	}

	function removeMember(member: Pick<MemberView, 'id' | 'name'>) {
		session.removeMember(member);
	}

	function start() {
		session.start();
	}

	const finalEntries = $derived<ScoreEntry[]>(view ? scoreEntries(view.players) : []);

	function finalPlayer(entry: ScoreEntry) {
		return view?.players.find((p) => p.name === entry.name);
	}
</script>

<svelte:head>
	<title>{pageTitle(info.name)}</title>
</svelte:head>

<SalaHeader
	{session}
	title={info.name}
	color={info.color}
	confirmLeave={snapshot?.stage === 'playing' && session.me !== null}
	leaveText="Na partida, isso conta como desistência."
>
	{#if session.client?.status === 'reconnecting'}
		<Chip color="orange">Reconectando…</Chip>
	{:else if prova && snapshot?.stage === 'playing'}
		<Chip>Prova {prova.index}</Chip>
	{/if}
</SalaHeader>

{#snippet finalScore(entry: ScoreEntry)}
	{@const player = finalPlayer(entry)}
	{#if player && player.eliminatedRound === null}
		<Lives lives={player.lives} />
	{:else if player}
		{player.left ? 'desistiu' : 'saiu'} na prova {player.eliminatedRound}
	{/if}
{/snippet}

{#snippet hostActions()}
	{#if isHost}
		<Button block variant="white" onclick={finish}>Encerrar partida</Button>
	{/if}
{/snippet}

<div class="stage">
	{#key screenKey}
		<!-- A prova conta toques desde o primeiro quadro: nela, a tela nova não ignora toques. -->
		<div class="screen" in:screenIn out:screenOut {@attach step !== 'prova' && settleTaps}>
			{#if screen === 'inicio' || screen === 'codigo' || screen === 'nome' || screen === 'conectando' || screen === 'erro'}
				<SalaEntrada {session}>
					{#snippet intro()}
						<Card color="yellow" padding="xl">
							<p class="lead">
								Provas de reflexo de poucos segundos, cada um no seu aparelho. O pior de cada prova perde um
								copinho. Sobra quem tiver copinho.
							</p>
						</Card>
					{/snippet}
				</SalaEntrada>
			{:else if screen === 'espera'}
				<SalaEspera {session} />
			{:else if screen === 'aguardando'}
				<SalaAguardando {session} text="Partida em andamento. Você entra na próxima." />
			{:else if step === 'result' && view?.last && point}
				<section class="flow">
					<ProvaResultado result={view.last} players={view.players} me={view.me} />
					<TimerBar remainingMs={point.remainingMs} totalMs={point.totalMs ?? 0} prefix="Próxima prova em " />
					<SalaAviso {session} />
					{@render hostActions()}
				</section>
			{:else if step === 'announce' && prova && point}
				<section class="flow">
					<Card color="yellow" padding="xl">
						<p class="label">Próxima prova</p>
						<p class="prova-name">{PROVAS[prova.kind].emoji} {PROVAS[prova.kind].name}</p>
						<p class="lead">{PROVAS[prova.kind].instruction}</p>
					</Card>
					<p class="count" aria-live="polite">{countdownLabel(point.remainingMs)}</p>
					{#if playing && myPlayer}
						<Card padding="md">
							<div class="mine-lives">
								<span class="strong">Seus copinhos</span>
								<Lives lives={myPlayer.lives} max={STARTING_LIVES} />
							</div>
						</Card>
					{:else}
						<Card color="blue" padding="md">
							<p class="strong">Você tá fora. Assista aí.</p>
						</Card>
					{/if}
					{@render hostActions()}
				</section>
			{:else if step === 'prova' && prova && edges}
				<section class="flow">
					{#if prova.kind === 'sinal'}
						<SinalVerde {edges} serverNow={() => session.client?.serverNow() ?? 0} {onresult} />
					{:else if prova.kind === 'cego'}
						<CronometroCego {edges} serverNow={() => session.client?.serverNow() ?? 0} {onresult} />
					{:else}
						<Metralhadora {edges} serverNow={() => session.client?.serverNow() ?? 0} {onresult} />
					{/if}
				</section>
			{:else if step === 'esperando' && prova && view}
				<section class="flow">
					{#if playing && mine}
						<Card color="teal" padding="xl">
							<div class="center">
								<p class="label">{prova.kind === 'metralhadora' ? 'Seus cliques' : 'Seu resultado'}</p>
								<p class="huge">{formatResult(prova.kind, { sent: true, value: mine.value })}</p>
								<p>Travado! Agora é esperar a galera.</p>
							</div>
						</Card>
					{:else}
						<Card color="blue" padding="md">
							<p class="strong">Você tá fora. Assista aí: {PROVAS[prova.kind].name}.</p>
						</Card>
					{/if}

					<section class="block" aria-labelledby="sent-title">
						<h3 id="sent-title">Já foram ({doneCount}/{alive.length})</h3>
						<ul class="rows">
							{#each alive as player (player.id)}
								{@const sent = player.sent || (player.id === view.me && mine !== null)}
								<li class={['row', { sent }]}>
									<span class="status" aria-hidden="true">{sent ? '✓' : '…'}</span>
									<span class="name">{player.name}</span>
									{#if player.id === view.me}<Chip color="blue">você</Chip>{/if}
									<span class="visually-hidden">{sent ? 'já foi' : 'ainda não foi'}</span>
									<Lives lives={player.lives} max={STARTING_LIVES} />
									{#if isHost && player.id !== snapshot?.me}
										<Button variant="white" onclick={() => removeMember(player)}>Tirar</Button>
									{/if}
								</li>
							{/each}
						</ul>
						{#if out.length > 0}
							<p class="hint">Fora: {joinNames(out.map((p) => p.name))}</p>
						{/if}
					</section>
					<SalaAviso {session} />
					{@render hostActions()}
				</section>
			{:else if screen === 'fim' && view}
				<section class="flow">
					<SalaAnfitriaoFora {session} />
					{#if view.last}
						<ProvaResultado result={view.last} players={view.players} me={view.me} />
					{/if}
					<FinalScoreboard
						entries={finalEntries}
						score={finalScore}
						me={myPlayer?.name}
						onplayagain={isHost ? start : undefined}
					/>
					<SalaAviso {session} />
					<SalaTrocarJogo {session} />
					{#if !isHost}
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

	.strong {
		font-weight: 700;
		overflow-wrap: anywhere;
	}

	.hint {
		color: var(--ink-soft);
		font-size: var(--text-sm);
	}

	h3 {
		font-size: var(--text-lg);
	}

	.prova-name {
		font-size: var(--text-2xl);
		font-weight: 700;
		line-height: 1.1;
	}

	.count {
		font-size: var(--text-display);
		font-weight: 700;
		line-height: 1;
		text-align: center;
		font-variant-numeric: tabular-nums;
	}

	.mine-lives {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
	}

	.center {
		display: grid;
		justify-items: center;
		gap: var(--space-2);
		text-align: center;
	}

	.huge {
		font-size: var(--text-display);
		font-weight: 700;
		line-height: 1;
		font-variant-numeric: tabular-nums;
	}

	/* minmax(0, 1fr): sem isso a trilha cresce até o nome inteiro (nowrap) e a linha passa da tela. */
	.block {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-3);
	}

	.rows {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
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

	/* Já foi: verde, para quem falta (branco) saltar aos olhos. */
	.row.sent {
		background: var(--teal);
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
</style>
