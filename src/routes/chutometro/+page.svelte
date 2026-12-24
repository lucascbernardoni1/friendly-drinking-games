<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import Button from '#lib/components/Button.svelte';
	import Card from '#lib/components/Card.svelte';
	import CategoryCard from '#lib/components/CategoryCard.svelte';
	import Chip from '#lib/components/Chip.svelte';
	import FinalScoreboard from '#lib/components/FinalScoreboard.svelte';
	import Lives from '#lib/components/Lives.svelte';
	import Regua from '#lib/games/chutometro/Regua.svelte';
	import { STARTING_LIVES, formatValue, parseGuess, scoreEntries } from '#lib/games/chutometro/rules.ts';
	import type { ChutometroAction, ChutometroView, RoundEntry } from '#lib/games/chutometro/types.ts';
	import { getGame } from '#lib/games/index.ts';
	import { HISTORY_KEY, serializeHistory } from '#lib/games/se-passou/storage.ts';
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
	import { formatAsOf, joinNames } from '#lib/utils/format.ts';
	import { askConfirm } from '#lib/utils/confirm.svelte.ts';
	import { screenIn, screenOut, settleTaps } from '#lib/utils/motion.ts';
	import { readItem, writeItem } from '#lib/utils/storage.ts';

	const info = getGame('chutometro');
	const ROUTE = resolve('chutometro/');
	// Os getters só são chamados no navegador (ações e onMount), nunca no prerender.
	const local = () => localStorage;

	/** Ação do jogo sem o turn, que vem da pergunta na tela. */
	type Move = {
		[K in ChutometroAction['type']]: Omit<Extract<ChutometroAction, { type: K }>, 'turn'>;
	}[ChutometroAction['type']];

	const session = new SalaSession<ChutometroView>({
		gameId: 'chutometro',
		route: ROUTE,
		minPlayers: info.minPlayers,
		initialCarry: savedHistory
	});

	let guessInput = $state('');

	const snapshot = $derived(session.snapshot);
	const view = $derived(session.view);
	const host = $derived(session.host);
	const isHost = $derived(session.isHost);
	const hostName = $derived(session.hostName);
	const me = $derived(session.me);

	const screen = $derived.by(() => {
		if (session.screen === 'jogo' && view) {
			return view.phase === 'guessing' ? 'rodada' : view.phase === 'revealed' ? 'revelacao' : 'fim';
		}
		return session.screen;
	});

	/** Chave das transições: pergunta nova (inclusive ao pular) troca a tela. */
	const screenKey = $derived(
		(screen === 'rodada' || screen === 'revelacao') && view
			? `${screen}-${view.round}-${view.question.text}`
			: screen
	);

	const alive = $derived(view?.players.filter((p) => p.lives > 0) ?? []);
	const out = $derived(view?.players.filter((p) => p.lives === 0) ?? []);
	const missing = $derived(alive.filter((p) => !p.sent));
	const myPlayer = $derived(view?.players.find((p) => p.id === me?.id) ?? null);
	const canGuess = $derived(myPlayer !== null && myPlayer.lives > 0);
	const parsedGuess = $derived(parseGuess(guessInput));

	onMount(() => session.mount());

	// O anfitrião guarda o histórico de perguntas no aparelho, junto com o do Se passou.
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
		if (!view) return;
		session.send({ ...move, turn: view.turn });
	}

	function sendGuess(event: SubmitEvent) {
		event.preventDefault();
		if (parsedGuess === null || session.client?.status !== 'open') return;
		act({ type: 'guess', value: parsedGuess });
		guessInput = '';
	}

	async function revealNow() {
		const names = missing.map((p) => p.name);
		const text =
			names.length === alive.length
				? 'Ninguém chutou, então ninguém perde vida.'
				: `${joinNames(names)} ${names.length === 1 ? 'perde' : 'perdem'} 1 vida.`;
		const ok = await askConfirm({
			title: 'Revelar agora?',
			text,
			accept: 'Revelar',
			key: () => `${view?.turn}/${view?.phase}`
		});
		if (ok) act({ type: 'reveal' });
	}

	async function skip() {
		const someoneSent = alive.some((p) => p.sent);
		if (
			!someoneSent ||
			(await askConfirm({
				title: 'Pular a pergunta?',
				text: 'Os chutes dessa rodada somem.',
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

	function start() {
		session.start();
	}

	/** Linha de uma pessoa na rodada, para leitor de tela (na tela, quem mostra isso é a régua). */
	function entryText(entry: RoundEntry, unit?: string): string {
		return [guessText(entry, unit), lossText(entry)].filter(Boolean).join('. ');
	}

	function guessText(entry: RoundEntry, unit?: string): string {
		if (entry.guess === null) return `${entry.name} não chutou`;
		if (entry.distance === 0) return `${entry.name} cravou: ${formatValue(entry.guess, unit)}`;
		return `${entry.name} chutou ${formatValue(entry.guess, unit)} e errou por ${formatValue(entry.distance ?? 0, unit)}`;
	}

	function livesOf(id: string): number {
		return view?.players.find((p) => p.id === id)?.lives ?? 0;
	}

	function lossText(entry: RoundEntry): string {
		if (!entry.lostLife) return '';
		const lives = livesOf(entry.id);
		if (lives === 0) return 'Tá fora!';
		return `Perdeu 1 vida. ${lives === 1 ? 'Resta 1.' : `Restam ${lives}.`}`;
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
	confirmLeave={snapshot?.stage === 'playing' && me !== null}
	leaveText="Na partida, isso conta como desistência."
>
	{#if session.client?.status === 'reconnecting'}
		<Chip color="orange">Reconectando…</Chip>
	{:else if view && snapshot?.stage === 'playing'}
		<Chip>Rodada {view.round}</Chip>
	{/if}
</SalaHeader>

{#snippet questionCard(v: ChutometroView)}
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
						<Card color="pink" padding="xl">
							<p class="lead">
								Cada um chuta no próprio celular. A régua mostra todo mundo e a resposta: quem ficar mais
								longe perde vida.
							</p>
						</Card>
					{/snippet}
				</SalaEntrada>
			{:else if screen === 'espera'}
				<SalaEspera {session} />
			{:else if screen === 'aguardando'}
				<SalaAguardando {session} text="Partida em andamento. Você entra na próxima." />
			{:else if screen === 'rodada' && view}
				<section class="flow">
					<SalaAnfitriaoFora {session} />
					{@render questionCard(view)}

					{#if !canGuess}
						<Card color="blue" padding="md">
							<p class="strong">Você tá fora. Assista aí.</p>
						</Card>
					{:else if view.myGuess !== null}
						<Card color="teal" padding="md">
							<p class="strong">Você chutou {formatValue(view.myGuess, view.question.unit)}</p>
						</Card>
					{:else}
						<form class="guess" onsubmit={sendGuess}>
							<label class="visually-hidden" for="guess">Seu chute</label>
							<div class="guess-row">
								<input
									id="guess"
									class="text-input"
									bind:value={guessInput}
									inputmode="decimal"
									autocomplete="off"
									placeholder="Seu chute"
									enterkeyhint="send"
									aria-describedby="guess-preview"
								/>
								{#if view.question.unit}<span class="unit">{view.question.unit}</span>{/if}
							</div>
							<p id="guess-preview" class="hint" aria-live="polite">
								{#if parsedGuess !== null}
									Seu chute: <strong>{formatValue(parsedGuess, view.question.unit)}</strong>
								{:else if guessInput.trim()}
									Só números. Use vírgula pra decimal (ex.: 3,5).
								{:else}
									Ninguém vê seu chute até revelar.
								{/if}
							</p>
							<Button block type="submit" disabled={parsedGuess === null || session.client?.status !== 'open'}>
								Enviar
							</Button>
						</form>
					{/if}

					<section class="block" aria-labelledby="sent-title">
						<h3 id="sent-title">Já chutaram ({alive.length - missing.length}/{alive.length})</h3>
						<ul class="rows">
							{#each alive as player (player.id)}
								<li class={['row', { sent: player.sent }]}>
									<span class="status" aria-hidden="true">{player.sent ? '✓' : '…'}</span>
									<span class="name">{player.name}</span>
									<span class="visually-hidden">{player.sent ? 'já chutou' : 'ainda não chutou'}</span>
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
					{#if isHost}
						<div class="actions">
							{#if missing.length > 0}
								<Button block variant="yellow" onclick={revealNow}>Revelar agora</Button>
							{/if}
							<Button block variant="white" onclick={skip}>Pular pergunta</Button>
							<Button block variant="white" onclick={finish}>Encerrar partida</Button>
						</div>
					{/if}
				</section>
			{:else if screen === 'revelacao' && view && view.result}
				{@const result = view.result}
				{@const nailed = result.entries.filter((e) => e.distance === 0).map((e) => e.name)}
				{@const silent = result.entries.filter((e) => e.guess === null && e.lostLife).map((e) => e.name)}
				{@const gone = result.entries.filter((e) => e.lostLife && livesOf(e.id) === 0).map((e) => e.name)}
				<section class="flow">
					<SalaAnfitriaoFora {session} />
					{@render questionCard(view)}
					<Card color="teal">
						<p class="label">Resposta</p>
						<p class="big">{formatValue(result.answer, view.question.unit)}</p>
					</Card>

					{#if result.entries.some((e) => e.guess !== null)}
						<Regua {result} />
					{/if}

					<ol class="visually-hidden">
						{#each result.entries as entry (entry.id)}
							<li>{entryText(entry, view.question.unit)}</li>
						{/each}
					</ol>
					{#if nailed.length > 0}
						<Card color="teal" padding="md">
							<p class="strong">
								{joinNames(nailed)} {nailed.length === 1 ? 'cravou' : 'cravaram'} a resposta!
							</p>
						</Card>
					{/if}
					<!-- Quem não chutou não aparece na régua: sem isto, perderia vida sem explicação na tela. -->
					{#if silent.length > 0}
						<Card color="orange" padding="md">
							<p class="strong">
								{joinNames(silent)}
								{silent.length === 1 ? 'não chutou e perdeu 1 vida.' : 'não chutaram e perderam 1 vida cada.'}
							</p>
						</Card>
					{/if}
					{#if gone.length > 0}
						<Card color="orange" padding="md">
							<p class="strong">{joinNames(gone)} {gone.length === 1 ? 'tá' : 'tão'} fora!</p>
						</Card>
					{/if}
					{#if result.losers.length === 0}
						<Card color="yellow" padding="md">
							<p class="strong">Empatou geral. Ninguém perde vida.</p>
						</Card>
					{/if}

					<SalaAviso {session} />
					{#if isHost}
						<div class="footer">
							<Button block onclick={() => act({ type: 'next' })}>
								{alive.length <= 1 ? 'Ver quem ganhou' : 'Próxima pergunta'}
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
					<FinalScoreboard entries={finalEntries} score={finalScore} onplayagain={isHost ? start : undefined} />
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

	.actions,
	.guess {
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
		font-variant-numeric: tabular-nums;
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

	.text-input {
		min-width: 0;
		min-height: var(--tap-size);
		padding: var(--space-3) var(--space-4);
		background: var(--white);
		border: var(--border);
		border-radius: var(--radius);
		color: var(--ink);
		font-size: var(--text-base);
	}

	.text-input:focus-visible {
		outline: 3px solid var(--blue);
		outline-offset: 3px;
	}

	.text-input::placeholder {
		color: var(--ink-soft);
		opacity: 1;
	}

	.guess-row {
		display: flex;
		align-items: center;
		gap: var(--space-3);
	}

	.guess-row .text-input {
		flex: 1;
		font-size: var(--text-xl);
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}

	.unit {
		font-size: var(--text-lg);
		font-weight: 700;
	}

	.question {
		font-size: var(--text-xl);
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

	/* Já chutou: verde, para quem falta (branco) saltar aos olhos. */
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
