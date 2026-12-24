<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import Button from '#lib/components/Button.svelte';
	import Card from '#lib/components/Card.svelte';
	import CategoryCard from '#lib/components/CategoryCard.svelte';
	import Chip from '#lib/components/Chip.svelte';
	import FinalScoreboard from '#lib/components/FinalScoreboard.svelte';
	import OptionPicker from '#lib/components/OptionPicker.svelte';
	import TimerBar from '#lib/components/TimerBar.svelte';
	import { getGame } from '#lib/games/index.ts';
	import { serializeHistory } from '#lib/games/se-passou/storage.ts';
	import AttemptList from '#lib/games/tarja-preta/AttemptList.svelte';
	import DossierCard from '#lib/games/tarja-preta/DossierCard.svelte';
	import { cleanGuess, MAX_GUESS_LENGTH } from '#lib/games/tarja-preta/match.ts';
	import {
		buildDossierTokens,
		CENSOR_FIRST_BASE,
		DEFAULT_LAPS,
		DEFAULT_SECONDS,
		DETECTIVE_FIRST_POINTS,
		LAP_OPTIONS,
		OVER_CUT_PENALTY,
		riskBonus,
		SECONDS_OPTIONS
	} from '#lib/games/tarja-preta/rules.ts';
	import SubmissionGallery from '#lib/games/tarja-preta/SubmissionGallery.svelte';
	import {
		canPass,
		censorDuty,
		NOTHING_SENT,
		recordSent,
		remainingMs,
		type CensorSent
	} from '#lib/games/tarja-preta/timeline.ts';
	import type {
		TarjaPretaAction,
		TarjaPretaSettings,
		TarjaPretaView,
		TarjaStage
	} from '#lib/games/tarja-preta/types.ts';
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

	const info = getGame('tarja-preta');
	/** Pistas já usadas neste aparelho (só o anfitrião grava). */
	const HISTORY_KEY = 'rodada:tarja-preta:history';
	const local = () => localStorage;

	const session = new SalaSession<TarjaPretaView>({
		gameId: 'tarja-preta',
		route: resolve('tarja-preta/'),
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

	const settings = $derived<TarjaPretaSettings>(
		(snapshot?.settings as TarjaPretaSettings | undefined) ?? {
			laps: DEFAULT_LAPS,
			seconds: DEFAULT_SECONDS
		}
	);

	const screen = $derived.by(() => {
		if (session.screen !== 'jogo' || !view) return session.screen;
		if (view.phase === 'censoring') return 'censurar';
		if (view.phase === 'guessing') return 'palpite';
		if (view.phase === 'revealed') return 'revelacao';
		return 'fim';
	});

	const turnKey = $derived(view ? `${view.startedAt}-${view.turn}` : '');
	const stageKey = $derived(view ? `${turnKey}-${view.activeDossier?.stage ?? 0}` : '');
	const screenKey = $derived(
		screen === 'censurar'
			? `censurar-${turnKey}`
			: screen === 'palpite'
				? `palpite-${stageKey}`
				: screen === 'revelacao'
					? `revelacao-${turnKey}`
					: screen
	);

	// Relógio pela hora do servidor: usado na barra da censura e na espera do anfitrião fora.
	let frames = $state(0);
	const now = $derived.by(() => {
		void frames;
		void snapshot;
		return session.client?.serverNow() ?? 0;
	});
	const remaining = $derived(view ? remainingMs(view, now) : 0);
	const ticking = $derived(screen === 'censurar' || screen === 'revelacao');
	$effect(() => {
		if (!ticking) return;
		let frame = requestAnimationFrame(function loop() {
			frames += 1;
			doDuty();
			frame = requestAnimationFrame(loop);
		});
		return () => cancelAnimationFrame(frame);
	});

	// Rascunho de tarjas do censor, preso ao turno atual.
	let draftCensor = $state.raw<{ key: string; hidden: number[] }>({ key: '', hidden: [] });
	const draftHidden = $derived(draftCensor.key === turnKey ? draftCensor.hidden : []);
	const wordCount = $derived(view?.clueWords?.length ?? 0);
	const draftVisible = $derived(Math.max(0, wordCount - draftHidden.length));
	const hasValidDraft = $derived(
		wordCount >= 2 && draftHidden.length >= 1 && draftHidden.length < wordCount
	);
	const canLockCensor = $derived(hasValidDraft && online && remaining > 0);
	const draftPreviewTokens = $derived(
		view?.clueWords ? buildDossierTokens(view.clueWords, draftHidden, false) : []
	);
	const mySubmittedTokens = $derived(
		view?.clueWords && view.myHidden ? buildDossierTokens(view.clueWords, view.myHidden, true) : []
	);

	// Rascunho do palpite do Detetive, preso à tentativa atual.
	let draftGuess = $state.raw<{ key: string; text: string }>({ key: '', text: '' });
	const guessText = $derived(draftGuess.key === stageKey ? draftGuess.text : '');
	const canSendGuess = $derived(cleanGuess(guessText) !== '' && online);

	const playing = $derived(view?.players.filter((p) => !p.left) ?? []);
	const censors = $derived(playing.filter((p) => !p.isDetective));
	const sentCount = $derived(censors.filter((p) => p.sent).length);
	const inMatch = $derived(playing.some((p) => p.id === view?.me));
	const isLastRound = $derived(view !== null && view.round >= view.totalRounds);
	const showPass = $derived(
		view !== null && canPass(view, now, { isHost, hostConnected: session.host?.connected ?? false })
	);

	const solvedAttempt = $derived(view?.attempts.find((a) => !a.superseded && a.correct) ?? null);
	const firstFailedAttempt = $derived(
		screen === 'palpite' && view && view.attempts.length > 0 ? view.attempts[0] ?? null : null
	);

	const finalEntries = $derived<ScoreEntry[]>(
		view?.players.map((p) => ({ name: p.name, score: p.score })) ?? []
	);

	const formatPoints = (entry: ScoreEntry) =>
		`${entry.score} ${Math.abs(entry.score) === 1 ? 'ponto' : 'pontos'}`;

	const formatDelta = (n: number) => (n > 0 ? `+${n}` : String(n));

	function send(action: TarjaPretaAction) {
		session.send(action);
	}

	function toggleWord(index: number) {
		if (!view?.clueWords || view.myHidden !== null || remaining === 0) return;
		const current = draftHidden;
		if (current.includes(index)) {
			draftCensor = { key: turnKey, hidden: current.filter((i) => i !== index) };
		} else if (current.length < view.clueWords.length - 1) {
			draftCensor = { key: turnKey, hidden: [...current, index].sort((a, b) => a - b) };
		}
	}

	function clearCensor() {
		draftCensor = { key: turnKey, hidden: [] };
	}

	function lockCensor() {
		if (!view || !canLockCensor) return;
		const action: TarjaPretaAction = {
			type: 'censor',
			hidden: draftHidden,
			auto: false,
			turn: view.turn
		};
		if (session.sendRoom({ t: 'game', action })) {
			sent = recordSent(view, now, sent, { type: 'censor' });
		}
	}

	function sendGuess(event: SubmitEvent) {
		event.preventDefault();
		if (!view?.activeDossier || !canSendGuess) return;
		send({ type: 'guess', text: guessText, stage: view.activeDossier.stage, turn: view.turn });
	}

	function giveUp() {
		if (!view?.activeDossier || !online) return;
		send({ type: 'giveUp', stage: view.activeDossier.stage, turn: view.turn });
	}

	function judge(stage: TarjaStage, correct: boolean) {
		if (!view || !online) return;
		send({ type: 'judge', stage, correct, turn: view.turn });
	}

	function pass() {
		if (!view || !online) return;
		send({ type: 'next', turn: view.turn });
	}

	async function skip() {
		if (!view || !online) return;
		if (
			(view.phase === 'censoring' && sentCount === 0) ||
			(await askConfirm({
				title: 'Pular esta pista?',
				text: 'As tarjas e palpites desta rodada somem.',
				accept: 'Pular',
				key: () => view?.turn
			}))
		) {
			send({ type: 'skip', turn: view.turn });
		}
	}

	function finish() {
		if (!online) return;
		void session.confirmFinish();
	}

	function change(patch: Partial<TarjaPretaSettings>) {
		session.sendRoom({ t: 'settings', settings: { ...settings, ...patch } });
	}

	// Envio automático no fim do tempo e aviso de fechamento da censura.
	let sent: CensorSent = NOTHING_SENT;
	function doDuty() {
		if (!view) return;
		const duty = censorDuty(view, now, hasValidDraft, sent);
		if (!duty) return;
		const action: TarjaPretaAction =
			duty.type === 'censor'
				? { type: 'censor', hidden: draftHidden, auto: true, turn: view.turn }
				: { type: 'close', turn: view.turn };
		if (session.sendRoom({ t: 'game', action })) sent = recordSent(view, now, sent, duty);
	}

	// O anfitrião guarda no aparelho as pistas já usadas, para não repetir na próxima noite.
	$effect(() => {
		const history = view?.history;
		if (history) writeItem(local, HISTORY_KEY, serializeHistory(history));
	});

	function savedHistory(): unknown {
		try {
			return JSON.parse(readItem(local, HISTORY_KEY) ?? 'null');
		} catch {
			return null;
		}
	}

	const lapsText = (laps: number) => `${laps} ${laps === 1 ? 'volta' : 'voltas'}`;
	const wordsText = (n: number) => `${n} ${n === 1 ? 'palavra' : 'palavras'}`;
	const visibleWordsText = (n: number) => `${n} ${n === 1 ? 'palavra visível' : 'palavras visíveis'}`;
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
			label="Voltas (cada um é Detetive)"
			options={LAP_OPTIONS.map((value) => ({ value, text: String(value) }))}
			value={settings.laps}
			disabled={!online}
			onchange={(laps) => change({ laps })}
		/>
		<OptionPicker
			label="Tempo pra censurar"
			options={SECONDS_OPTIONS.map((value) => ({ value, text: `${value}s` }))}
			value={settings.seconds}
			disabled={!online}
			onchange={(seconds) => change({ seconds })}
		/>
		{@render rulesHint()}
	</Card>
{/snippet}

{#snippet rulesHint()}
	<p class="hint">
		Quem deixar menos palavras manda a pista pro Detetive. Acertou de 1ª: +{DETECTIVE_FIRST_POINTS} pro
		Detetive e até +{CENSOR_FIRST_BASE + riskBonus(1)} pro censor. Cortou demais: {OVER_CUT_PENALTY} e abre
		2ª chance.
	</p>
{/snippet}

{#snippet startButton(text: string)}
	<Button block disabled={memberCount < info.minPlayers || !online} onclick={() => session.start(settings)}>
		{text}
	</Button>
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
								Um jogador é o Detetive. O resto vê a pista e compete passando tarja preta nas palavras — quem
								arriscar deixar menos palavras manda o dossiê!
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
								<p class="strong">{lapsText(settings.laps)}, {settings.seconds}s pra censurar</p>
								{@render rulesHint()}
							</Card>
							<p class="lead">Esperando {hostName} começar.</p>
						{/if}
					{/snippet}
				</SalaEspera>
			{:else if screen === 'aguardando'}
				<SalaAguardando {session} text="Partida em andamento. Você entra na próxima." />
			{:else if screen === 'censurar' && view}
				<section class="flow">
					<TimerBar remainingMs={remaining} totalMs={view.censorMs} />
					<SalaAnfitriaoFora {session} />

					{#if view.isDetective}
						<CategoryCard theme={view.categoryTheme} name={view.categoryName} color="yellow">
							{#snippet chips()}<Chip>Detetive</Chip>{/snippet}
							<h2 class="hero">Sua vez de investigar!</h2>
							<p class="lead">
								A galera tá passando tarja preta na pista agora. Já já o dossiê mais ousado cai na sua tela.
							</p>
						</CategoryCard>
					{:else if !inMatch}
						<CategoryCard theme={view.categoryTheme} name={view.categoryName}>
							<h2 class="spectator-title">Você tá só assistindo esta partida.</h2>
						</CategoryCard>
					{:else}
						<CategoryCard theme={view.categoryTheme} name={view.categoryName} color="yellow">
							{#snippet chips()}
								<Chip>Detetive: {view?.detectiveName}</Chip>
								{#if view?.restarted}<Chip color="orange">Recomeçou do zero</Chip>{/if}
							{/snippet}
							<p class="label">Segredo pra {view.detectiveName} descobrir</p>
							<h2 class="secret">{view.answer}</h2>
						</CategoryCard>

						{#if view.myHidden !== null}
							<Card color="teal" padding="md">
								<p class="label">Tarjas travadas!</p>
								<p class="strong">
									Você deixou {visibleWordsText(wordCount - view.myHidden.length)}. Agora é torcer pra ganhar o
									leilão sem cortar demais.
								</p>
							</Card>
							<DossierCard tokens={mySubmittedTokens} stamp="Seu dossiê" stampColor="teal" compact />
						{:else if remaining === 0}
							<Card color="yellow" padding="md">
								<p class="strong">Acabou o tempo! Montando o dossiê…</p>
							</Card>
						{:else if view.clueWords}
							<div class="editor">
								<p class="hint">
									Toque nas palavras pra cobrir com tarja preta. Quem deixar <strong>menos palavras</strong> manda
									a pista!
								</p>
								<DossierCard
									words={view.clueWords}
									hidden={draftHidden}
									stamp={visibleWordsText(draftVisible)}
									stampColor={draftHidden.length === 0 ? 'white' : draftVisible <= 2 ? 'pink' : 'yellow'}
									ontoggle={toggleWord}
								/>

								{#if draftHidden.length > 0}
									<div class="preview-strip">
										<p class="label">Como {view.detectiveName} vai ver</p>
										<DossierCard tokens={draftPreviewTokens} highlight="white" compact />
										<p class="hint">
											Se {view.detectiveName} acertar de 1ª com {wordsText(draftVisible)}:
											<strong>+{CENSOR_FIRST_BASE + riskBonus(draftVisible)} pontos</strong>.
										</p>
									</div>
								{:else}
									<p class="hint">Cubra pelo menos 1 palavra pra poder travar.</p>
								{/if}

								<div class="actions">
									<Button block disabled={!canLockCensor} onclick={lockCensor}>
										Travar tarjas ({wordsText(draftVisible)})
									</Button>
									{#if draftHidden.length > 0}
										<Button block variant="white" onclick={clearCensor}>Limpar tarjas</Button>
									{/if}
								</div>
							</div>
						{/if}
					{/if}

					<section class="block" aria-labelledby="censors-title">
						<h3 id="censors-title">Censores ({sentCount}/{censors.length})</h3>
						<ul class="rows">
							{#each playing as player (player.id)}
								<li class={['row', { sent: player.sent, detective: player.isDetective }]}>
									<span class="status" aria-hidden="true">
										{player.isDetective ? '🔎' : player.sent ? '✓' : '…'}
									</span>
									<span class="name">{player.name}</span>
									<span class="visually-hidden">
										{player.isDetective ? 'Detetive' : player.sent ? 'já travou' : 'censurando'}
									</span>
									{#if player.isDetective}<Chip color="yellow">Detetive</Chip>{/if}
									{#if player.id === view.me}<Chip color="blue">você</Chip>{/if}
									{#if isHost && player.id !== view.me}
										<Button variant="white" disabled={!online} onclick={() => session.removeMember(player)}>
											Tirar
										</Button>
									{/if}
								</li>
							{/each}
						</ul>
					</section>

					<SalaAviso {session} />
					{#if isHost}
						<div class="actions">
							<Button block variant="white" disabled={!online} onclick={skip}>Pular pista</Button>
							<Button block variant="white" disabled={!online} onclick={finish}>Encerrar partida</Button>
						</div>
					{/if}
				</section>
			{:else if screen === 'palpite' && view && view.activeDossier}
				{@const dossier = view.activeDossier}
				<section class="flow">
					<SalaAnfitriaoFora {session} />

					{#if firstFailedAttempt}
						<Card color="orange" padding="md">
							<div class="chips">
								<Chip color="white">2ª chance!</Chip>
								<Chip color="yellow">{firstFailedAttempt.censorName} cortou demais ({OVER_CUT_PENALTY})</Chip>
							</div>
							<p class="strong">
								{#if firstFailedAttempt.guess === null}
									{view.detectiveName} passou na 1ª pista.
								{:else}
									“{firstFailedAttempt.guess}” não era.
								{/if}
								Agora entra o 2º dossiê mais ousado!
							</p>
							<DossierCard tokens={firstFailedAttempt.tokens} highlight="white" compact />
						</Card>
					{/if}

					{#if !view.isDetective && view.answer}
						<Card color="yellow" padding="md">
							<p class="label">Segredo da rodada</p>
							<p class="secret-inline">{view.answer}</p>
						</Card>
					{/if}

					<div class="dossier-wrap">
						<h2 class="dossier-heading">
							{#if dossier.stage === 0}
								{dossier.censorName} venceu o leilão deixando {wordsText(dossier.visibleCount)}!
							{:else}
								{dossier.censorName} assumiu a 2ª chance com {wordsText(dossier.visibleCount)}.
							{/if}
						</h2>
						<CategoryCard theme={view.categoryTheme} name={view.categoryName} bare>
							<DossierCard
								stamp={dossier.stage === 0 ? 'CONFIDENCIAL · 1ª' : 'CONFIDENCIAL · 2ª'}
								stampColor={dossier.stage === 0 ? 'yellow' : 'blue'}
								tokens={dossier.tokens}
								highlight={view.isDetective ? 'white' : 'yellow'}
							/>
						</CategoryCard>
					</div>

					{#if view.isDetective}
						<form class="form" onsubmit={sendGuess}>
							<label class="label" for="guess-input">Seu palpite</label>
							<input
								id="guess-input"
								name="guess"
								class="text-input"
								value={guessText}
								oninput={(event) => (draftGuess = { key: stageKey, text: event.currentTarget.value })}
								maxlength={MAX_GUESS_LENGTH}
								autocomplete="off"
								autocapitalize="off"
								spellcheck="false"
								placeholder="O que é isso?"
								enterkeyhint="send"
								aria-describedby="guess-hint"
							/>
							<p id="guess-hint" class="hint">
								{#if dossier.hasSecondChance}
									Se errar ou passar, abre a 2ª chance com outro dossiê.
								{:else}
									Última chance nesta rodada.
								{/if}
							</p>
							<Button block type="submit" disabled={!canSendGuess}>Chutar</Button>
							<Button block variant="white" disabled={!online} onclick={giveUp}>
								Não sei (passar)
							</Button>
						</form>
					{:else}
						<Card color="blue" padding="md">
							<p class="strong">Esperando {view.detectiveName} mandar o palpite…</p>
						</Card>
					{/if}

					<SalaAviso {session} />
					{#if isHost}
						<div class="actions">
							<Button block variant="white" disabled={!online} onclick={skip}>Pular pista</Button>
							<Button block variant="white" disabled={!online} onclick={finish}>Encerrar partida</Button>
						</div>
					{/if}
				</section>
			{:else if screen === 'revelacao' && view}
				<section class="flow">
					<SalaAnfitriaoFora {session} />
					<CategoryCard theme={view.categoryTheme} name={view.categoryName} color={solvedAttempt ? 'teal' : 'orange'}>
						{#snippet chips()}
							{#if solvedAttempt}
								<Chip color="yellow">
									{solvedAttempt.stage === 0 ? 'Acertou de 1ª!' : 'Acertou na 2ª chance!'}
								</Chip>
							{:else if view?.aborted === 'no-submissions'}
								<Chip color="white">Sem tarjas</Chip>
							{:else if view?.aborted === 'detective-left'}
								<Chip color="white">Cancelada</Chip>
							{:else}
								<Chip color="white">Cortaram demais!</Chip>
							{/if}
						{/snippet}
						<h2 class="secret">{view.answer}</h2>
						{#if view.clueWords}
							<p class="full-clue">{view.clueWords.join(' ')}</p>
						{/if}
						{#if view.note}<p class="note">{view.note}</p>{/if}
					</CategoryCard>

					{#if view.aborted === 'no-submissions'}
						<p class="lead">Ninguém travou tarjas a tempo. Rodada sem pontos.</p>
					{:else if view.aborted === 'detective-left'}
						<p class="lead">{view.detectiveName} saiu da sala. Rodada cancelada.</p>
					{:else if view.attempts.length > 0}
						<AttemptList
							attempts={view.attempts}
							detectiveName={view.detectiveName}
							me={view.me}
							disabled={!online}
							onjudge={isHost ? judge : undefined}
						/>
					{/if}

					{#if view.gallery && view.gallery.length > 0}
						<SubmissionGallery entries={view.gallery} me={view.me} />
					{/if}

					<section class="block" aria-labelledby="scores-title">
						<h3 id="scores-title">Placar</h3>
						<ul class="rows">
							{#each [...view.players].sort((a, b) => b.score - a.score) as player (player.id)}
								{@const delta =
									view.roundDeltas && Object.hasOwn(view.roundDeltas, player.id)
										? view.roundDeltas[player.id]!
										: 0}
								<li class={['row', { gained: delta > 0, lost: delta < 0 }]}>
									<span class="name">{player.name}</span>
									{#if player.id === view.me}<Chip color="blue">você</Chip>{/if}
									{#if delta !== 0}
										<Chip color={delta > 0 ? 'yellow' : 'orange'}>{formatDelta(delta)}</Chip>
									{/if}
									<span class="score-val">{player.score}</span>
								</li>
							{/each}
						</ul>
					</section>

					<SalaAviso {session} />
					{#if showPass}
						{#if !isHost}<p class="lead">{hostName} caiu. Passe você.</p>{/if}
						<div class="footer">
							<Button block disabled={!online} onclick={pass}>
								{isLastRound ? 'Ver placar' : 'Próxima rodada'}
							</Button>
						</div>
					{:else}
						<p class="lead">Esperando {hostName} seguir.</p>
					{/if}
					{#if isHost}
						<Button block variant="white" disabled={!online} onclick={finish}>Encerrar partida</Button>
					{/if}
				</section>
			{:else if screen === 'fim' && view}
				<section class="flow">
					<SalaAnfitriaoFora {session} />
					<FinalScoreboard entries={finalEntries} formatScore={formatPoints} me={session.me?.name} />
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
	.form,
	.editor,
	.preview-strip,
	.dossier-wrap {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
	}

	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	.label {
		font-size: var(--text-sm);
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.06em;
	}

	.hero,
	.secret {
		font-size: var(--text-2xl);
		overflow-wrap: break-word;
	}

	.secret-inline {
		font-size: var(--text-xl);
		font-weight: 700;
		overflow-wrap: break-word;
	}

	.lead {
		font-size: var(--text-lg);
		font-weight: 500;
	}

	.dossier-heading {
		font-size: var(--text-lg);
		line-height: 1.3;
	}

	.spectator-title {
		font-size: var(--text-base);
	}

	.strong {
		font-weight: 700;
	}

	.hint {
		color: var(--ink-soft);
		font-size: var(--text-sm);
	}

	.full-clue {
		font-size: var(--text-base);
		font-weight: 500;
	}

	.note {
		font-size: var(--text-sm);
		font-weight: 500;
	}

	h3 {
		font-size: var(--text-lg);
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

	.row.sent,
	.row.gained {
		background: var(--teal);
	}

	.row.detective {
		background: var(--yellow);
	}

	.row.lost {
		background: var(--bg);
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
		width: 1.5rem;
		font-weight: 700;
		text-align: center;
	}

	.score-val {
		font-size: var(--text-lg);
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}

	.footer {
		position: sticky;
		bottom: max(var(--space-4), env(safe-area-inset-bottom));
	}
</style>
