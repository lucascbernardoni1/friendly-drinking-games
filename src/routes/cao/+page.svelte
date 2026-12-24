<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import Button from '#lib/components/Button.svelte';
	import Card from '#lib/components/Card.svelte';
	import CategoryCard from '#lib/components/CategoryCard.svelte';
	import Chip from '#lib/components/Chip.svelte';
	import FinalScoreboard from '#lib/components/FinalScoreboard.svelte';
	import {
		DEFAULT_ROUNDS,
		FOOL_POINTS,
		MAX_BLUFF_LENGTH,
		ROUND_OPTIONS,
		TRUTH_POINTS,
		formatBluff,
		scoreEntries
	} from '#lib/games/cao/rules.ts';
	import type {
		CaoAction,
		CaoRevealOption,
		CaoSettings,
		CaoView
	} from '#lib/games/cao/types.ts';
	import { getGame } from '#lib/games/index.ts';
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

	const info = getGame('cao');
	const ROUTE = resolve('cao/');

	/** Ação do jogo sem o turn, que vem da tela atual. */
	type Move = {
		[K in CaoAction['type']]: Omit<Extract<CaoAction, { type: K }>, 'turn'>;
	}[CaoAction['type']];

	const session = new SalaSession<CaoView>({
		gameId: 'cao',
		route: ROUTE,
		minPlayers: info.minPlayers
	});

	const snapshot = $derived(session.snapshot);
	const view = $derived(session.view);
	const isHost = $derived(session.isHost);
	const hostName = $derived(session.hostName);
	const me = $derived(session.me);
	const memberCount = $derived(snapshot?.members.length ?? 0);

	const settings = $derived<CaoSettings>(
		(snapshot?.settings as CaoSettings | undefined) ?? { rounds: DEFAULT_ROUNDS }
	);

	const screen = $derived.by(() => {
		if (session.screen === 'jogo' && view) {
			if (view.phase === 'writing') return 'escrever';
			if (view.phase === 'voting') return 'votar';
			if (view.phase === 'revealed') return 'revelacao';
			return 'fim';
		}
		return session.screen;
	});

	const screenKey = $derived(
		(screen === 'escrever' || screen === 'votar' || screen === 'revelacao') && view
			? `${screen}-${view.round}-${view.prompt.id}`
			: screen
	);

	// Rascunho do caô e da escolha de voto: zeram automaticamente ao trocar de fase/pergunta.
	const turnKey = $derived(view ? `${view.round}-${view.turn}` : null);
	let bluffDraft = $state.raw<{ key: string; text: string }>({ key: '', text: '' });
	const bluffText = $derived(bluffDraft.key === turnKey ? bluffDraft.text : '');
	const formattedBluff = $derived(formatBluff(bluffText));

	let voteDraft = $state.raw<{ key: string; optionId: string | null }>({ key: '', optionId: null });
	const selectedVote = $derived(voteDraft.key === turnKey ? voteDraft.optionId : null);

	const activePlayers = $derived(view?.players.filter((p) => !p.left) ?? []);
	const missing = $derived(activePlayers.filter((p) => !p.done));
	const leftPlayers = $derived(view?.players.filter((p) => p.left) ?? []);
	const isLastRound = $derived(view !== null && view.round >= view.totalRounds);

	const finalEntries = $derived<ScoreEntry[]>(view ? scoreEntries(view.players) : []);

	onMount(() => session.mount());

	function setRounds(rounds: number) {
		if (!isHost || rounds === settings.rounds) return;
		session.sendRoom({ t: 'settings', settings: { rounds } });
	}

	function start() {
		session.start(settings);
	}

	function act(move: Move) {
		if (!view) return;
		session.send({ ...move, turn: view.turn });
	}

	function updateBluff(event: Event & { currentTarget: HTMLInputElement }) {
		if (!turnKey) return;
		bluffDraft = { key: turnKey, text: event.currentTarget.value };
	}

	function sendBluff(event: SubmitEvent) {
		event.preventDefault();
		if (!formattedBluff || session.client?.status !== 'open') return;
		act({ type: 'bluff', text: bluffText });
		if (turnKey) bluffDraft = { key: turnKey, text: '' };
	}

	function pickOption(optionId: string) {
		if (!turnKey) return;
		voteDraft = { key: turnKey, optionId };
	}

	function confirmVote() {
		if (!selectedVote || session.client?.status !== 'open') return;
		act({ type: 'vote', optionId: selectedVote });
	}

	async function openVoteNow() {
		const sentCount = activePlayers.length - missing.length;
		const nobody = sentCount === 0;
		const names = missing.map((p) => p.name);
		const ok = await askConfirm({
			title: nobody ? 'Pular direto pra verdade?' : 'Abrir a votação agora?',
			text: nobody
				? 'Ninguém mandou caô ainda.'
				: `${joinNames(names)} ${names.length === 1 ? 'fica' : 'ficam'} sem caô na rodada, mas ainda ${names.length === 1 ? 'vota' : 'votam'}.`,
			accept: nobody ? 'Pular' : 'Abrir votação',
			key: () => `${view?.turn}/${view?.phase}`
		});
		if (ok) act({ type: 'open-vote' });
	}

	async function skipPrompt() {
		const someoneSent = activePlayers.some((p) => p.done);
		if (
			!someoneSent ||
			(await askConfirm({
				title: 'Pular essa pergunta?',
				text: 'Os caôs enviados nessa rodada somem.',
				accept: 'Pular',
				key: () => `${view?.turn}/${view?.phase}`
			}))
		) {
			act({ type: 'skip' });
		}
	}

	async function revealNow() {
		const names = missing.map((p) => p.name);
		const text =
			names.length === activePlayers.length
				? 'Ninguém votou, então ninguém pontua.'
				: `${joinNames(names)} ${names.length === 1 ? 'fica' : 'ficam'} sem voto.`;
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

	function promptParts(text: string): string[] {
		return text.split('____');
	}

	function truthOption(options: readonly CaoRevealOption[]): CaoRevealOption | undefined {
		return options.find((o) => o.isTruth);
	}

	function bluffOptions(options: readonly CaoRevealOption[]): CaoRevealOption[] {
		return options.filter((o) => !o.isTruth);
	}

	function pointsText(points: number): string {
		if (points === 0) return '0 pts';
		return `+${points} ${points === 1 ? 'pt' : 'pts'}`;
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

{#snippet promptCard(v: CaoView)}
	{@const parts = promptParts(v.prompt.text)}
	<CategoryCard theme={v.prompt.categoryTheme} name={v.prompt.categoryName}>
		{#snippet chips()}
			{#if v.restarted}
				<Chip color="orange">Recomeçou do zero</Chip>
			{/if}
		{/snippet}
		<h2 class="prompt">
			{#each parts as part, index (index)}
				{part}{#if index < parts.length - 1}<span class="blank" aria-label="lacuna">____</span>{/if}
			{/each}
		</h2>
	</CategoryCard>
{/snippet}

{#snippet roundsPicker()}
	<Card>
		<p class="label">Rodadas</p>
		<div class="round-options" role="radiogroup" aria-label="Quantas rodadas">
			{#each ROUND_OPTIONS as option (option)}
				<button
					type="button"
					class={['round-btn', { selected: settings.rounds === option }]}
					role="radio"
					aria-checked={settings.rounds === option}
					onclick={() => setRounds(option)}
				>
					{option} rodadas
				</button>
			{/each}
		</div>
		<p class="hint">+{TRUTH_POINTS} pts pra quem acerta a verdade · +{FOOL_POINTS} pt por pessoa enganada.</p>
	</Card>
{/snippet}

{#snippet startButton(text: string)}
	<Button block disabled={memberCount < info.minPlayers} onclick={start}>{text}</Button>
	{#if memberCount < info.minPlayers}
		<p class="hint">Precisa de pelo menos {info.minPlayers} pessoas. Mande o link pra galera.</p>
	{/if}
{/snippet}

{#snippet statusList(title: string, doneLabel: string, pendingLabel: string)}
	<section class="block" aria-labelledby="progress-title">
		<h3 id="progress-title">{title} ({activePlayers.length - missing.length}/{activePlayers.length})</h3>
		<ul class="rows">
			{#each activePlayers as player (player.id)}
				<li class={['row', { sent: player.done }]}>
					<span class="status" aria-hidden="true">{player.done ? '✓' : '…'}</span>
					<span class="name">{player.name}</span>
					<span class="visually-hidden">{player.done ? doneLabel : pendingLabel}</span>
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
{/snippet}

<div class="stage">
	{#key screenKey}
		<div class="screen" in:screenIn out:screenOut {@attach settleTaps}>
			{#if screen === 'inicio' || screen === 'codigo' || screen === 'nome' || screen === 'conectando' || screen === 'erro'}
				<SalaEntrada {session}>
					{#snippet intro()}
						<Card color={info.color} padding="xl">
							<p class="lead">
								Todo mundo inventa uma mentira pra completar o fato ou o verbete. Depois vocês tentam achar a
								verdade: ganha ponto quem acerta e quem engana a galera.
							</p>
						</Card>
					{/snippet}
				</SalaEntrada>
			{:else if screen === 'espera'}
				<SalaEspera {session}>
					{#snippet actions()}
						{#if isHost}
							{@render roundsPicker()}
							{@render startButton('Começar')}
						{:else}
							<Card padding="md">
								<p class="label">Partida</p>
								<p class="strong">{settings.rounds} rodadas</p>
								<p class="hint">+{TRUTH_POINTS} pts acertando a verdade · +{FOOL_POINTS} pt por enganado.</p>
							</Card>
							<p class="lead">Esperando {hostName} começar.</p>
						{/if}
					{/snippet}
				</SalaEspera>
			{:else if screen === 'aguardando'}
				<SalaAguardando {session} text="Partida em andamento. Você entra na próxima." />
			{:else if screen === 'escrever' && view}
				<section class="flow">
					<SalaAnfitriaoFora {session} />
					{@render promptCard(view)}

					{#if !view.isPlayer}
						<Card color="blue" padding="md">
							<p class="strong">Você tá só assistindo esta partida.</p>
						</Card>
					{:else if view.myBluff !== null}
						<Card color="teal">
							<p class="label">Seu caô</p>
							<p class="big">{view.myBluff}</p>
							<p class="strong">Agora é esperar a galera mandar os deles.</p>
						</Card>
					{:else}
						{#if view.myNotice === 'truth'}
							{#key view.myAttempt}
								<Card color="yellow" padding="md" role="alert">
									<p class="strong">Você acertou a verdade! Invente um caô pra enganar a galera.</p>
								</Card>
							{/key}
						{/if}
						<form class="form" onsubmit={sendBluff}>
							<label class="label" for="cao-bluff">Invente um caô</label>
							<input
								id="cao-bluff"
								class="text-input"
								value={bluffText}
								oninput={updateBluff}
								maxlength={MAX_BLUFF_LENGTH}
								autocomplete="off"
								placeholder="Escreva uma mentira convincente"
								enterkeyhint="send"
							/>
							<p class="hint">
								{#if bluffText.length > MAX_BLUFF_LENGTH - 15}
									{bluffText.length}/{MAX_BLUFF_LENGTH} caracteres.
								{:else}
									Escreva como se fosse verdade. Ninguém vê antes da votação.
								{/if}
							</p>
							<Button block type="submit" disabled={!formattedBluff || session.client?.status !== 'open'}>
								Enviar caô
							</Button>
						</form>
					{/if}

					{@render statusList('Já mandaram o caô', 'já mandou', 'ainda escrevendo')}

					<SalaAviso {session} />
					{#if isHost}
						<div class="actions">
							{#if missing.length > 0}
								<Button block variant="yellow" onclick={openVoteNow}>Ir pra votação</Button>
							{/if}
							<Button block variant="white" onclick={skipPrompt}>Pular pergunta</Button>
							<Button block variant="white" onclick={finish}>Encerrar partida</Button>
						</div>
					{/if}
				</section>
			{:else if screen === 'votar' && view}
				<section class="flow">
					<SalaAnfitriaoFora {session} />
					{@render promptCard(view)}

					<section class="block" aria-labelledby="vote-title">
						<h3 id="vote-title">Qual é a verdade?</h3>
						{#if view.isPlayer && view.myVote === null}
							<p class="hint">Escolha a opção que você acha verdadeira. Não vale votar no próprio caô.</p>
						{/if}
						<ul class="options" role="radiogroup" aria-labelledby="vote-title">
							{#each view.options as option (option.id)}
								{@const picked = (view.myVote ?? selectedVote) === option.id}
								{@const disabled = !view.isPlayer || view.myVote !== null || option.own}
								<li>
									<button
										type="button"
										class={['option-btn', { selected: picked, own: option.own, voted: view.myVote === option.id }]}
										role="radio"
										aria-checked={picked}
										{disabled}
										onclick={() => pickOption(option.id)}
									>
										<span class="option-text">{option.text}</span>
										{#if option.own}
											<Chip>seu caô</Chip>
										{:else if view.myVote === option.id}
											<Chip color="white">seu voto</Chip>
										{/if}
									</button>
								</li>
							{/each}
						</ul>
					</section>

					{#if view.isPlayer && view.myVote !== null}
						<Card color="teal" padding="md">
							<p class="strong">Voto enviado! Agora é esperar a galera.</p>
						</Card>
					{:else if view.isPlayer}
						<div class="footer">
							<Button
								block
								disabled={!selectedVote || session.client?.status !== 'open'}
								onclick={confirmVote}
							>
								Confirmar voto
							</Button>
						</div>
					{/if}

					{@render statusList('Já votaram', 'já votou', 'ainda não votou')}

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
				{@const truth = truthOption(result.options)}
				{@const bluffs = bluffOptions(result.options)}
				<section class="flow">
					<SalaAnfitriaoFora {session} />
					{@render promptCard(view)}

					<Card color="teal">
						<p class="label">A verdade</p>
						<p class="big">{result.answer}</p>
						{#if result.note}
							<p class="note">{result.note}</p>
						{/if}
						{#if truth && truth.voterNames.length > 0}
							<div class="chips-block">
								<p class="strong">Acertaram (+{TRUTH_POINTS} pts):</p>
								<div class="meta">
									{#each truth.voterNames as name, i (truth.voterIds[i])}
										<Chip color="white">{name}</Chip>
									{/each}
								</div>
							</div>
						{:else}
							<p class="strong">Ninguém acertou essa!</p>
						{/if}
					</Card>

					{#if bluffs.length > 0}
						<section class="block" aria-labelledby="bluffs-title">
							<h3 id="bluffs-title">Os caôs da rodada</h3>
							<ul class="rows">
								{#each bluffs as bluff (bluff.id)}
									{@const fooled = bluff.voterNames.length > 0}
									<Card as="li" color={fooled ? 'yellow' : 'white'} padding="md">
										<div class="bluff-head">
											<p class="bluff-text">“{bluff.text}”</p>
											<span class="bluff-pts">{fooled ? pointsText(bluff.foolPoints) : '0 pts'}</span>
										</div>
										<p class="bluff-author">
											Caô de <strong>{joinNames(bluff.authorNames)}</strong>
										</p>
										{#if fooled}
											<div class="meta">
												<span class="fell-label">Caíram:</span>
												{#each bluff.voterNames as name, i (bluff.voterIds[i])}
													<Chip color="white">{name}</Chip>
												{/each}
											</div>
										{:else}
											<p class="hint">Ninguém caiu nesse.</p>
										{/if}
									</Card>
								{/each}
							</ul>
						</section>
					{/if}

					<section class="block" aria-labelledby="round-gains-title">
						<h3 id="round-gains-title">Placar até agora</h3>
						<ul class="rows">
							{#each [...view.players].sort((a, b) => b.score - a.score) as player (player.id)}
								{@const gain = result.gains.find((g) => g.id === player.id)}
								<li class="row">
									<span class="name">{player.name}</span>
									{#if player.id === me?.id}<Chip color="blue">você</Chip>{/if}
									{#if gain && gain.points > 0}
										<Chip color="teal">{pointsText(gain.points)}</Chip>
									{/if}
									<span class="pts-pill">{player.score} pts</span>
								</li>
							{/each}
						</ul>
					</section>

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
						{@render roundsPicker()}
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

	.big {
		font-size: var(--text-2xl);
		font-weight: 700;
		line-height: 1.1;
		overflow-wrap: anywhere;
	}

	.strong {
		font-weight: 700;
	}

	.note {
		font-weight: 500;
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

	.chips-block {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}

	.prompt {
		font-size: var(--text-xl);
		line-height: 1.25;
	}

	.blank {
		display: inline-block;
		padding: 0 var(--space-2);
		background: var(--yellow);
		border: var(--border-thin);
		border-radius: var(--radius-sm);
		font-size: 0.85em;
		line-height: 1.1;
		vertical-align: baseline;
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

	.round-options {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: var(--space-2);
	}

	.round-btn {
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

	.round-btn.selected {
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

	.option-btn {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		width: 100%;
		min-height: var(--tap-size);
		padding: var(--space-3) var(--space-4);
		background: var(--white);
		border: var(--border);
		border-radius: var(--radius);
		box-shadow: var(--shadow-sm);
		text-align: left;
		font-weight: 700;
		cursor: pointer;
	}

	.option-btn.selected {
		background: var(--yellow);
	}

	.option-btn.voted {
		background: var(--teal);
	}

	.option-btn:disabled {
		background: var(--bg);
		box-shadow: none;
		color: var(--ink-soft);
		cursor: default;
	}

	.option-btn.voted:disabled {
		background: var(--teal);
		color: var(--ink);
	}

	.option-text {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}

	@media (prefers-reduced-motion: no-preference) {
		.round-btn,
		.option-btn:not(:disabled) {
			transition:
				transform 80ms ease,
				box-shadow 80ms ease;
		}

		@media (hover: hover) {
			.round-btn:hover,
			.option-btn:not(:disabled):hover {
				transform: translate(-1px, -1px);
				box-shadow: var(--shadow-md);
			}
		}

		.round-btn:active,
		.option-btn:not(:disabled):active {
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

	/* Já mandou: verde, para quem falta (branco) saltar aos olhos. */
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

	.bluff-head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space-3);
	}

	.bluff-text {
		font-size: var(--text-lg);
		font-weight: 700;
		overflow-wrap: anywhere;
	}

	.bluff-pts {
		flex-shrink: 0;
		font-size: var(--text-base);
		font-weight: 700;
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}

	.bluff-author {
		font-size: var(--text-sm);
		font-weight: 500;
	}

	.fell-label {
		font-size: var(--text-sm);
		font-weight: 700;
	}

	.footer {
		position: sticky;
		bottom: max(var(--space-4), env(safe-area-inset-bottom));
	}
</style>
