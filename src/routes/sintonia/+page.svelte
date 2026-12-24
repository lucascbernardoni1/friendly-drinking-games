<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import Button from '#lib/components/Button.svelte';
	import Card from '#lib/components/Card.svelte';
	import CategoryCard from '#lib/components/CategoryCard.svelte';
	import Chip from '#lib/components/Chip.svelte';
	import FinalScoreboard from '#lib/components/FinalScoreboard.svelte';
	import { getGame } from '#lib/games/index.ts';
	import EspectroBar from '#lib/games/sintonia/EspectroBar.svelte';
	import {
		DEFAULT_GUESS,
		DEFAULT_LAPS,
		MAX_CLUE_LENGTH,
		MAX_LAPS,
		MIN_LAPS,
		cleanClue,
		formatLaps,
		scoreEntries,
		verdictLabel
	} from '#lib/games/sintonia/rules.ts';
	import type {
		GuessPoints,
		SintoniaAction,
		SintoniaSettings,
		SintoniaView
	} from '#lib/games/sintonia/types.ts';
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
	import type { ScoreEntry, SurfaceColor } from '#lib/types.ts';
	import { joinNames } from '#lib/utils/format.ts';
	import { askConfirm } from '#lib/utils/confirm.svelte.ts';
	import { screenIn, screenOut, settleTaps } from '#lib/utils/motion.ts';

	const info = getGame('sintonia');
	const ROUTE = resolve('sintonia/');
	const LAP_OPTIONS = Array.from({ length: MAX_LAPS - MIN_LAPS + 1 }, (_, i) => MIN_LAPS + i);

	/** Ação do jogo sem o turn, que vem da rodada na tela. */
	type Move = {
		[K in SintoniaAction['type']]: Omit<Extract<SintoniaAction, { type: K }>, 'turn'>;
	}[SintoniaAction['type']];

	const session = new SalaSession<SintoniaView>({
		gameId: 'sintonia',
		route: ROUTE,
		minPlayers: info.minPlayers
	});

	const snapshot = $derived(session.snapshot);
	const view = $derived(session.view);
	const isHost = $derived(session.isHost);
	const hostName = $derived(session.hostName);
	const me = $derived(session.me);
	const memberCount = $derived(snapshot?.members.length ?? 0);

	const settings = $derived<SintoniaSettings>(
		(snapshot?.settings as SintoniaSettings | undefined) ?? { laps: DEFAULT_LAPS }
	);

	const screen = $derived.by(() => {
		if (session.screen === 'jogo' && view) {
			return view.phase === 'guessing' ? 'rodada' : view.phase === 'revealed' ? 'revelacao' : 'fim';
		}
		return session.screen;
	});

	/** Trocar espectro, chegar a dica ou mudar de rodada renova a transição da tela. */
	const screenKey = $derived(
		(screen === 'rodada' || screen === 'revelacao') && view
			? `${screen}-${view.round}-${view.spectrum.id}-${view.clue === null ? 'sem-dica' : 'dica'}`
			: screen
	);

	// Rascunho do ponteiro: vale só para o espectro/turno atual; muda de espectro → volta ao meio (50).
	const turnKey = $derived(view ? `${view.round}-${view.turn}` : null);
	let draft = $state.raw<{ key: string; value: number } | null>(null);
	const guessValue = $derived(draft !== null && draft.key === turnKey ? draft.value : DEFAULT_GUESS);

	// Rascunho da dica da guia: trocar o espectro sobe o turn e limpa o campo.
	let clueDraft = $state.raw<{ key: string; text: string }>({ key: '', text: '' });
	const clueText = $derived(clueDraft.key === turnKey ? clueDraft.text : '');
	const cleanedClue = $derived(cleanClue(clueText));

	const guide = $derived(view?.players.find((p) => p.id === view.guideId) ?? null);
	const guideName = $derived(guide?.name ?? 'a guia');
	const activeGuessers = $derived(view?.players.filter((p) => !p.left && p.id !== view.guideId) ?? []);
	const missing = $derived(activeGuessers.filter((p) => !p.sent));
	const leftPlayers = $derived(view?.players.filter((p) => p.left) ?? []);
	const isLastRound = $derived(view !== null && view.round >= view.totalRounds);

	const finalEntries = $derived<ScoreEntry[]>(view ? scoreEntries(view.players) : []);

	onMount(() => session.mount());

	function setLaps(laps: number) {
		if (!isHost || laps === settings.laps) return;
		session.sendRoom({ t: 'settings', settings: { laps } });
	}

	function start() {
		session.start(settings);
	}

	function setGuess(value: number) {
		if (!turnKey) return;
		draft = { key: turnKey, value };
	}

	function act(move: Move) {
		if (!view) return;
		session.send({ ...move, turn: view.turn });
	}

	function updateClue(event: Event & { currentTarget: HTMLInputElement }) {
		if (!turnKey) return;
		clueDraft = { key: turnKey, text: event.currentTarget.value };
	}

	function sendClue(event: SubmitEvent) {
		event.preventDefault();
		if (!cleanedClue || session.client?.status !== 'open') return;
		act({ type: 'clue', text: clueText });
	}

	function confirmGuess() {
		if (session.client?.status !== 'open') return;
		act({ type: 'guess', value: guessValue });
	}

	function skipSpectrum() {
		act({ type: 'skip' });
	}

	async function revealNow() {
		const names = missing.map((p) => p.name);
		const text =
			names.length === activeGuessers.length
				? 'Ninguém chutou ainda, então ninguém pontua.'
				: `${joinNames(names)} ${names.length === 1 ? 'fica' : 'ficam'} com 0 pontos.`;
		const ok = await askConfirm({
			title: 'Revelar agora?',
			text,
			accept: 'Revelar',
			key: () => `${view?.turn}/${view?.phase}`
		});
		if (ok) act({ type: 'reveal' });
	}

	function finish() {
		void session.confirmFinish();
	}

	function removeMember(member: Pick<MemberView, 'id' | 'name'>) {
		session.removeMember(member);
	}

	function pointsColor(points: GuessPoints | number): SurfaceColor {
		if (points >= 4) return 'teal';
		if (points === 3) return 'yellow';
		if (points === 2) return 'blue';
		return 'white';
	}

	function pointsText(points: number): string {
		if (points === 0) return '0 pts';
		return `+${points} ${points === 1 ? 'pt' : 'pts'}`;
	}

	function roundsSummary(laps: number, count: number): string {
		const rounds = laps * count;
		const vezes = laps === 1 ? '1 vez' : `${laps} vezes`;
		return count >= info.minPlayers
			? `${rounds} rodadas · cada um guia ${vezes}`
			: `Cada um guia ${vezes}`;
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
	leaveText="Na partida, você sai das próximas rodadas."
>
	{#if session.client?.status === 'reconnecting'}
		<Chip color="orange">Reconectando…</Chip>
	{:else if view && snapshot?.stage === 'playing'}
		<Chip>Rodada {view.round}/{view.totalRounds}</Chip>
	{/if}
</SalaHeader>

{#snippet lapsPicker()}
	<Card>
		<p class="label">Voltas</p>
		<div class="lap-options" role="radiogroup" aria-label="Quantas voltas">
			{#each LAP_OPTIONS as option (option)}
				<button
					type="button"
					class={['lap-btn', { selected: settings.laps === option }]}
					role="radio"
					aria-checked={settings.laps === option}
					onclick={() => setLaps(option)}
				>
					{formatLaps(option)}
				</button>
			{/each}
		</div>
		<p class="hint">{roundsSummary(settings.laps, memberCount)}</p>
	</Card>
{/snippet}

{#snippet startButton(text: string)}
	<Button block disabled={memberCount < info.minPlayers} onclick={start}>{text}</Button>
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
								Um vê o ponto secreto num espectro e escreve uma dica. O resto desliza a barra tentando
								acertar onde cai.
							</p>
						</Card>
					{/snippet}
				</SalaEntrada>
			{:else if screen === 'espera'}
				<SalaEspera {session}>
					{#snippet actions()}
						{#if isHost}
							{@render lapsPicker()}
							{@render startButton('Começar')}
						{:else}
							<Card padding="md">
								<p class="label">Partida</p>
								<p class="strong">{formatLaps(settings.laps)} · {roundsSummary(settings.laps, memberCount)}</p>
							</Card>
							<p class="lead">Esperando {hostName} começar.</p>
						{/if}
					{/snippet}
				</SalaEspera>
			{:else if screen === 'aguardando'}
				<SalaAguardando {session} text="Partida em andamento. Você entra na próxima." />
			{:else if screen === 'rodada' && view}
				<section class="flow">
					<SalaAnfitriaoFora {session} />

					{#if view.isGuide}
						{#if view.clue === null}
							<Card color="yellow" padding="md">
								<p class="label">Sua vez de guiar</p>
								<p class="strong">Escreva uma dica pra galera acertar a faixa verde. Não mostre a tela!</p>
							</Card>
						{/if}
						<CategoryCard theme={view.spectrum.categoryTheme} name={view.spectrum.categoryName}>
							{#snippet chips()}
								{#if view?.restarted}
									<Chip color="orange">Recomeçou do zero</Chip>
								{/if}
							{/snippet}
							<EspectroBar left={view.spectrum.left} right={view.spectrum.right} target={view.target} />
						</CategoryCard>
						{#if view.clue === null}
							<form class="form" onsubmit={sendClue}>
								<label class="label" for="sintonia-clue">Sua dica</label>
								<input
									id="sintonia-clue"
									class="text-input"
									value={clueText}
									oninput={updateClue}
									maxlength={MAX_CLUE_LENGTH}
									autocomplete="off"
									placeholder="Digite a dica"
									enterkeyhint="send"
								/>
								<p class="hint">
									{#if clueText.length > MAX_CLUE_LENGTH - 15}
										{clueText.length}/{MAX_CLUE_LENGTH} caracteres.
									{:else}
										Uma palavra ou frase curta. Nada de número.
									{/if}
								</p>
								<Button block type="submit" disabled={!cleanedClue || session.client?.status !== 'open'}>
									Enviar dica
								</Button>
							</form>
							{#if view.canSkip}
								<div class="actions">
									<Button block variant="white" onclick={skipSpectrum}>Trocar espectro</Button>
									<p class="hint">Você pode trocar enquanto não mandar a dica.</p>
								</div>
							{/if}
						{:else}
							<Card color="teal">
								<p class="label">Sua dica</p>
								<p class="big">{view.clue}</p>
								<p class="strong">Dica enviada! Agora é esperar a galera chutar.</p>
							</Card>
						{/if}
					{:else}
						{#if view.clue !== null}
							<Card color={info.color} padding="md">
								<p class="label">Dica de {guideName}</p>
								<p class="big">{view.clue}</p>
							</Card>
						{/if}
						<CategoryCard theme={view.spectrum.categoryTheme} name={view.spectrum.categoryName}>
							{#snippet chips()}
								<Chip>Guia: {guideName}</Chip>
								{#if view?.restarted}
									<Chip color="orange">Recomeçou do zero</Chip>
								{/if}
							{/snippet}
							{#if !view.isPlayer}
								<EspectroBar left={view.spectrum.left} right={view.spectrum.right} />
								<p class="strong">Você tá só assistindo esta partida.</p>
							{:else if view.myGuess !== null}
								<EspectroBar
									left={view.spectrum.left}
									right={view.spectrum.right}
									value={view.myGuess}
									locked
								/>
							{:else if view.clue === null}
								<EspectroBar left={view.spectrum.left} right={view.spectrum.right} />
							{:else}
								<p class="hint">Arraste o ponteiro até onde a dica cai.</p>
								<EspectroBar
									left={view.spectrum.left}
									right={view.spectrum.right}
									value={guessValue}
									interactive
									onchange={setGuess}
								/>
							{/if}
						</CategoryCard>
						{#if view.isPlayer && view.myGuess !== null}
							<Card color="teal" padding="md">
								<p class="strong">Chute travado! Agora é esperar a galera.</p>
							</Card>
						{:else if view.isPlayer && view.clue === null}
							<Card padding="md">
								<p class="strong">Esperando a dica de {guideName}…</p>
							</Card>
						{:else if view.isPlayer}
							<Button block onclick={confirmGuess} disabled={session.client?.status !== 'open'}>
								Travar chute
							</Button>
						{/if}
					{/if}

					<section class="block" aria-labelledby="sent-title">
						<h3 id="sent-title">
							Já chutaram ({activeGuessers.length - missing.length}/{activeGuessers.length})
						</h3>
						<ul class="rows">
							{#if guide && !guide.left}
								<li class={['row', { sent: view.clue !== null }]}>
									<img class="status" src={info.icon} alt="" />
									<span class="name">{guide.name}</span>
									<span class="visually-hidden">
										{view.clue !== null ? 'já mandou a dica' : 'escrevendo a dica'}
									</span>
									<Chip color="yellow">guia</Chip>
									{#if guide.id === me?.id}<Chip color="blue">você</Chip>{/if}
									<span class="pts-pill">{guide.score} pts</span>
									{#if isHost && guide.id !== snapshot?.me}
										<Button variant="white" onclick={() => removeMember(guide)}>Tirar</Button>
									{/if}
								</li>
							{/if}
							{#each activeGuessers as player (player.id)}
								<li class={['row', { sent: player.sent }]}>
									<span class="status" aria-hidden="true">{player.sent ? '✓' : '…'}</span>
									<span class="name">{player.name}</span>
									<span class="visually-hidden">{player.sent ? 'já chutou' : 'ainda não chutou'}</span>
									{#if player.id === me?.id}<Chip color="blue">você</Chip>{/if}
									<span class="pts-pill">{player.score} pts</span>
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
							<Button block variant="white" onclick={finish}>Encerrar partida</Button>
						</div>
					{/if}
				</section>
			{:else if screen === 'revelacao' && view && view.result}
				{@const result = view.result}
				<section class="flow">
					<SalaAnfitriaoFora {session} />
					<CategoryCard theme={view.spectrum.categoryTheme} name={view.spectrum.categoryName}>
						{#snippet chips()}
							<Chip>Guia: {result.guideName}</Chip>
						{/snippet}
						{#if view.clue !== null}
							<div class="reveal-clue">
								<p class="label">Dica</p>
								<p class="clue-text">{view.clue}</p>
							</div>
						{/if}
						<EspectroBar
							left={view.spectrum.left}
							right={view.spectrum.right}
							target={result.target}
							entries={result.entries}
							meId={me?.id ?? null}
						/>
					</CategoryCard>

					{#if result.guideLeft}
						<Card color="orange" padding="md">
							<p class="strong">{result.guideName} saiu da sala antes de revelar a rodada.</p>
						</Card>
					{/if}

					<ol class="rows">
						{#each result.entries as entry, index (entry.id)}
							{@const isMe = entry.id === me?.id}
							<Card as="li" color={pointsColor(entry.points)} padding="md">
								<div class="result-row">
									<span class={['rank-badge', { me: isMe }]} aria-hidden="true">
										{entry.guess === null ? '–' : index + 1}
									</span>
									<div class="result-info">
										<p class="result-name">
											<span>{entry.name}</span>
											{#if isMe}<Chip color="pink">você</Chip>{/if}
										</p>
										<p class="result-verdict">{verdictLabel(entry.points, entry.guess)}</p>
									</div>
									<span class="result-pts">{pointsText(entry.points)}</span>
								</div>
							</Card>
						{/each}
					</ol>

					{#if !result.guideLeft}
						<Card color={pointsColor(result.guidePoints)} padding="md">
							<div class="result-row">
								<span class="rank-badge" aria-hidden="true">
									<img class="badge-icon" src={info.icon} alt="" />
								</span>
								<div class="result-info">
									<p class="result-name">
										<span>{result.guideName}</span>
										<Chip color="white">guia</Chip>
										{#if result.guideId === me?.id}<Chip color="pink">você</Chip>{/if}
									</p>
									<p class="result-verdict">Média dos chutes da rodada</p>
								</div>
								<span class="result-pts">{pointsText(result.guidePoints)}</span>
							</div>
						</Card>
					{/if}

					<SalaAviso {session} />
					{#if isHost}
						<div class="footer">
							<Button block onclick={() => act({ type: 'next' })}>
								{isLastRound ? 'Ver placar final' : 'Próxima rodada'}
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
					<FinalScoreboard entries={finalEntries} me={me?.name} />
					<SalaAviso {session} />
					{#if isHost}
						{@render lapsPicker()}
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

	.strong {
		font-weight: 700;
	}

	.hint {
		color: var(--ink-soft);
		font-size: var(--text-sm);
	}

	.big {
		font-size: var(--text-2xl);
		font-weight: 700;
		line-height: 1.1;
		overflow-wrap: anywhere;
	}

	.form {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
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

	.reveal-clue {
		display: flex;
		flex-direction: column;
		gap: 0.1rem;
	}

	.clue-text {
		font-size: var(--text-xl);
		font-weight: 700;
		line-height: 1.15;
		overflow-wrap: anywhere;
	}

	h3 {
		font-size: var(--text-lg);
	}

	.lap-options {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: var(--space-2);
	}

	.lap-btn {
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

	.lap-btn.selected {
		background: var(--yellow);
	}

	@media (prefers-reduced-motion: no-preference) {
		.lap-btn {
			transition:
				transform 80ms ease,
				box-shadow 80ms ease;
		}

		@media (hover: hover) {
			.lap-btn:hover {
				transform: translate(-1px, -1px);
				box-shadow: var(--shadow-md);
			}
		}

		.lap-btn:active {
			transform: translate(2px, 2px);
			box-shadow: none;
		}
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

	.pts-pill {
		font-size: var(--text-sm);
		font-weight: 700;
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}

	.result-row {
		display: flex;
		align-items: center;
		gap: var(--space-3);
	}

	.rank-badge {
		display: grid;
		place-items: center;
		flex-shrink: 0;
		width: 2rem;
		height: 2rem;
		background: var(--white);
		border: var(--border-thin);
		border-radius: var(--radius-pill);
		font-size: var(--text-sm);
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}

	.rank-badge.me {
		background: var(--pink);
		border: var(--border);
	}

	.badge-icon {
		width: 78%;
		height: 78%;
	}

	.result-info {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 0.1rem;
	}

	.result-name {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
		font-weight: 700;
		overflow-wrap: anywhere;
	}

	.result-verdict {
		font-size: var(--text-sm);
		font-weight: 500;
	}

	.result-pts {
		flex-shrink: 0;
		font-size: var(--text-lg);
		font-weight: 700;
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}

	.footer {
		position: sticky;
		bottom: max(var(--space-4), env(safe-area-inset-bottom));
	}
</style>
