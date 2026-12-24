<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import Button from '#lib/components/Button.svelte';
	import Card from '#lib/components/Card.svelte';
	import CategoryCard from '#lib/components/CategoryCard.svelte';
	import Chip from '#lib/components/Chip.svelte';
	import FinalScoreboard from '#lib/components/FinalScoreboard.svelte';
	import TimerBar from '#lib/components/TimerBar.svelte';
	import { getGame } from '#lib/games/index.ts';
	import OptionPicker from '#lib/components/OptionPicker.svelte';
	import {
		answerDuty,
		canPass,
		NOTHING_SENT,
		recordSent,
		remainingMs,
		type AnswerSent
	} from '#lib/games/meia-palavra/timeline.ts';
	import { serializeHistory } from '#lib/games/se-passou/storage.ts';
	import AnswerList from '#lib/games/diferentao/AnswerList.svelte';
	import {
		cleanAnswer,
		DEFAULT_ROUNDS,
		DEFAULT_SECONDS,
		MAX_ANSWER_LENGTH,
		ROUND_OPTIONS,
		SECONDS_OPTIONS
	} from '#lib/games/vai-na-onda/rules.ts';
	import type {
		DiferentaoAction,
		DiferentaoSettings,
		DiferentaoView
	} from '#lib/games/diferentao/types.ts';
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
	import { askConfirm } from '#lib/utils/confirm.svelte.ts';
	import { screenIn, screenOut, settleTaps } from '#lib/utils/motion.ts';
	import { readItem, writeItem } from '#lib/utils/storage.ts';

	const info = getGame('diferentao');
	/** Perguntas já vistas neste aparelho (só o anfitrião grava). */
	const HISTORY_KEY = 'rodada:diferentao:history';
	// O getter só é chamado no navegador (ações e onMount), nunca no prerender.
	const local = () => localStorage;

	const session = new SalaSession<DiferentaoView>({
		gameId: 'diferentao',
		route: resolve('diferentao/'),
		minPlayers: info.minPlayers,
		initialCarry: savedHistory
	});

	onMount(() => session.mount());

	const snapshot = $derived(session.snapshot);
	const view = $derived(session.view);
	const isHost = $derived(session.isHost);
	const hostName = $derived(session.hostName);
	const memberCount = $derived(snapshot?.members.length ?? 0);
	const online = $derived(session.client?.status === 'open');

	const settings = $derived<DiferentaoSettings>(
		(snapshot?.settings as DiferentaoSettings | undefined) ?? {
			rounds: DEFAULT_ROUNDS,
			seconds: DEFAULT_SECONDS
		}
	);

	const screen = $derived.by(() => {
		if (session.screen !== 'jogo' || !view) return session.screen;
		return view.phase === 'writing' ? 'escrever' : view.phase === 'revealed' ? 'revelacao' : 'fim';
	});
	/** Partida e pergunta: o que é desta pergunta (rascunho, transição) não passa para a próxima. */
	const promptKey = $derived(view ? `${view.startedAt}-${view.turn}` : '');
	const screenKey = $derived(
		screen === 'escrever' || screen === 'revelacao' ? `${screen}-${promptKey}` : screen
	);

	// Relógio: hora do servidor a cada quadro e a cada snapshot.
	let frames = $state(0);
	const now = $derived.by(() => {
		void frames;
		void snapshot;
		return session.client?.serverNow() ?? 0;
	});
	const remaining = $derived(view ? remainingMs(view, now) : 0);
	const ticking = $derived(screen === 'escrever' || screen === 'revelacao');
	$effect(() => {
		if (!ticking) return;
		let frame = requestAnimationFrame(function loop() {
			frames += 1;
			doDuty();
			frame = requestAnimationFrame(loop);
		});
		return () => cancelAnimationFrame(frame);
	});

	let draft = $state.raw<{ key: string; text: string }>({ key: '', text: '' });
	const draftText = $derived(draft.key === promptKey ? draft.text : '');
	const canSend = $derived(cleanAnswer(draftText) !== '' && online && remaining > 0);

	const playing = $derived(view?.players.filter((p) => !p.left) ?? []);
	const sentCount = $derived(playing.filter((p) => p.sent).length);
	const inMatch = $derived(playing.some((p) => p.id === view?.me));
	const isLastRound = $derived(view !== null && view.round >= view.totalRounds);
	const showPass = $derived(
		view !== null && canPass(view, now, { isHost, hostConnected: session.host?.connected ?? false })
	);

	/** Placar da revelação, já com a rodada: quem lidera em amarelo. */
	const standings = $derived([...playing].sort((a, b) => b.score - a.score));
	const topScore = $derived(standings[0]?.score ?? 0);

	const finalEntries = $derived<ScoreEntry[]>(
		view?.players.map((p) => ({ name: p.name, score: p.score })) ?? []
	);

	function send(action: DiferentaoAction) {
		session.send(action);
	}

	function sendAnswer(event: SubmitEvent) {
		event.preventDefault();
		if (view && canSend) send({ type: 'answer', text: draftText, turn: view.turn });
	}

	// O que o celular manda sozinho: o rascunho no fim do tempo e o aviso para fechar a rodada.
	let sent: AnswerSent = NOTHING_SENT;
	function doDuty() {
		if (!view) return;
		const duty = answerDuty(view, now, cleanAnswer(draftText) !== '', sent);
		if (!duty) return;
		const action: DiferentaoAction =
			duty.type === 'answer'
				? { type: 'answer', text: draftText, turn: view.turn }
				: { type: 'close', turn: view.turn };
		if (session.sendRoom({ t: 'game', action })) sent = recordSent(view, now, sent, duty);
	}

	function merge(from: string, into: string) {
		if (view) send({ type: 'merge', from, into, turn: view.turn });
	}

	function judge(group: string, valid: boolean) {
		if (view) send({ type: 'judge', group, valid, turn: view.turn });
	}

	function split(group: string) {
		if (view) send({ type: 'split', group, turn: view.turn });
	}

	function pass() {
		if (view) send({ type: 'next', turn: view.turn });
	}

	async function skip() {
		if (!view) return;
		if (
			sentCount === 0 ||
			(await askConfirm({
				title: 'Pular o tema?',
				text: 'As respostas dessa rodada somem.',
				accept: 'Pular',
				key: () => `${view?.turn}/${view?.phase}`
			}))
		) {
			send({ type: 'skip', turn: view.turn });
		}
	}

	function finish() {
		void session.confirmFinish();
	}

	function change(patch: Partial<DiferentaoSettings>) {
		session.sendRoom({ t: 'settings', settings: { ...settings, ...patch } });
	}

	// O anfitrião guarda no aparelho as perguntas que já saíram, para não repetir na próxima noite.
	$effect(() => {
		const history = view?.history;
		if (history) writeItem(local, HISTORY_KEY, serializeHistory(history));
	});

	/** Histórico salvo neste aparelho, se houver; o servidor confere o conteúdo. */
	function savedHistory(): unknown {
		try {
			return JSON.parse(readItem(local, HISTORY_KEY) ?? 'null');
		} catch {
			return null;
		}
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
	leaveText="Na partida, você sai das próximas rodadas."
>
	{#if session.client?.status === 'reconnecting'}
		<Chip color="orange">Reconectando…</Chip>
	{:else if view && snapshot?.stage === 'playing'}
		<Chip><span class="visually-hidden">Rodada </span>{view.round}/{view.totalRounds}</Chip>
	{/if}
</SalaHeader>

{#snippet matchOptions()}
	<Card>
		<OptionPicker
			label="Rodadas"
			options={ROUND_OPTIONS.map((value) => ({ value, text: String(value) }))}
			value={settings.rounds}
			onchange={(rounds) => change({ rounds })}
		/>
		<OptionPicker
			label="Tempo pra escrever"
			options={SECONDS_OPTIONS.map((value) => ({ value, text: `${value}s` }))}
			value={settings.seconds}
			onchange={(seconds) => change({ seconds })}
		/>
		{@render pointsHint()}
	</Card>
{/snippet}

{#snippet pointsHint()}
	<p class="hint">1 ponto se ninguém mais escrever o mesmo que você.</p>
{/snippet}

{#snippet promptCard()}
	{#if view}
		<CategoryCard theme={view.prompt.categoryTheme} name={view.prompt.categoryName}>
			{#snippet chips()}
				{#if view?.restarted}<Chip color="orange">Recomeçou do zero</Chip>{/if}
			{/snippet}
			<h2 class="prompt">{view.prompt.text}</h2>
		</CategoryCard>
	{/if}
{/snippet}

{#snippet startButton(text: string)}
	<Button block disabled={memberCount < info.minPlayers} onclick={() => session.start(settings)}>{text}</Button>
	{#if memberCount < info.minPlayers}
		<p class="hint">Precisa de pelo menos {info.minPlayers} pessoas. Mande o link pra galera.</p>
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
								A tela mostra um tema. Cada um escreve uma resposta em segredo e só pontua quem escreveu algo
								que ninguém mais escreveu. Fugiu do tema? O anfitrião invalida.
							</p>
						</Card>
					{/snippet}
				</SalaEntrada>
			{:else if screen === 'espera'}
				<SalaEspera {session}>
					{#snippet actions()}
						{#if isHost}
							{@render matchOptions()}
							{@render startButton('Começar')}
						{:else}
							<Card padding="md">
								<p class="strong">{settings.rounds} rodadas, {settings.seconds}s pra escrever</p>
								{@render pointsHint()}
							</Card>
							<p class="lead">Esperando {hostName} começar.</p>
						{/if}
					{/snippet}
				</SalaEspera>
			{:else if screen === 'aguardando'}
				<SalaAguardando {session} text="Partida em andamento. Você entra na próxima." />
			{:else if screen === 'escrever' && view}
				<section class="flow">
					<TimerBar remainingMs={remaining} totalMs={view.answerMs} />
					<SalaAnfitriaoFora {session} />
					{@render promptCard()}

					{#if !inMatch}
						<Card color="blue" padding="md">
							<p class="strong">Você tá só assistindo esta partida.</p>
						</Card>
					{:else if view.myAnswer !== null}
						<Card color="teal" padding="md">
							<p class="label">Você mandou</p>
							<p class="mine">{view.myAnswer}</p>
						</Card>
					{:else if remaining === 0}
						<Card color="yellow" padding="md">
							<p class="strong">Acabou o tempo!</p>
						</Card>
					{:else}
						<form class="form" onsubmit={sendAnswer}>
							<label class="visually-hidden" for="answer">Sua resposta</label>
							<input
								id="answer"
								class="text-input"
								value={draftText}
								oninput={(event) => (draft = { key: promptKey, text: event.currentTarget.value })}
								maxlength={MAX_ANSWER_LENGTH}
								autocomplete="off"
								autocapitalize="off"
								spellcheck="false"
								placeholder="O que ninguém vai escrever?"
								enterkeyhint="send"
								aria-describedby="answer-hint"
							/>
							<p id="answer-hint" class="hint">Uma resposta só. Ninguém vê até revelar.</p>
							<Button block type="submit" disabled={!canSend}>Enviar</Button>
						</form>
					{/if}

					<section class="block" aria-labelledby="sent-title">
						<h3 id="sent-title">Já enviaram ({sentCount}/{playing.length})</h3>
						<ul class="rows">
							{#each playing as player (player.id)}
								<li class={['row', { sent: player.sent }]}>
									<span class="status" aria-hidden="true">{player.sent ? '✓' : '…'}</span>
									<span class="name">{player.name}</span>
									<span class="visually-hidden">{player.sent ? 'já enviou' : 'ainda escrevendo'}</span>
									{#if player.id === view.me}<Chip color="blue">você</Chip>{/if}
									{#if isHost && player.id !== view.me}
										<Button variant="white" onclick={() => session.removeMember(player)}>Tirar</Button>
									{/if}
								</li>
							{/each}
						</ul>
					</section>

					<SalaAviso {session} />
					{#if isHost}
						<div class="actions">
							<Button block variant="white" onclick={skip}>Pular tema</Button>
							<Button block variant="white" onclick={finish}>Encerrar partida</Button>
						</div>
					{/if}
				</section>
			{:else if screen === 'revelacao' && view && view.groups}
				<section class="flow">
					<SalaAnfitriaoFora {session} />
					{@render promptCard()}
					<AnswerList
						groups={view.groups}
						silent={view.silent ?? []}
						me={view.me}
						onjudge={isHost ? judge : undefined}
						onmerge={isHost ? merge : undefined}
						onsplit={isHost ? split : undefined}
					/>

					<section class="block" aria-labelledby="score-title">
						<h3 id="score-title">Placar</h3>
						<ul class="scores">
							{#each standings as player (player.id)}
								<li><Chip color={player.score === topScore ? 'yellow' : 'white'}>{player.name} <b>{player.score}</b></Chip></li>
							{/each}
						</ul>
					</section>

					<SalaAviso {session} />
					{#if showPass}
						{#if !isHost}<p class="lead">{hostName} caiu. Passe você.</p>{/if}
						<div class="footer">
							<Button block onclick={pass}>{isLastRound ? 'Ver placar' : 'Próxima'}</Button>
						</div>
					{:else}
						<p class="lead">Esperando {hostName} seguir.</p>
					{/if}
					{#if isHost}
						<Button block variant="white" onclick={finish}>Encerrar partida</Button>
					{/if}
				</section>
			{:else if screen === 'fim' && view}
				<section class="flow">
					<SalaAnfitriaoFora {session} />
					<FinalScoreboard entries={finalEntries} me={session.me?.name} />
					<SalaAviso {session} />
					<SalaTrocarJogo {session} />
					{#if isHost}
						{@render matchOptions()}
						{@render startButton('Jogar de novo')}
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

	.actions,
	.form {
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

	.prompt {
		font-size: var(--text-2xl);
		overflow-wrap: break-word;
	}

	.scores {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.mine {
		font-size: var(--text-lg);
		font-weight: 700;
		overflow-wrap: anywhere;
	}

	.text-input {
		min-width: 0;
		min-height: var(--tap-size);
		padding: var(--space-3) var(--space-4);
		background: var(--white);
		border: var(--border);
		border-radius: var(--radius);
		color: var(--ink);
		font-size: var(--text-base);
		font-weight: 500;
	}

	.text-input:focus-visible {
		outline: 3px solid var(--blue);
		outline-offset: 3px;
	}

	.text-input::placeholder {
		color: var(--ink-soft);
		opacity: 1;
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

	/* Já enviou: verde, para quem falta (branco) saltar aos olhos. */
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

	/* Fica grudado no rodapé para a ação estar sempre ao alcance. */
	.footer {
		position: sticky;
		bottom: max(var(--space-4), env(safe-area-inset-bottom));
	}
</style>
