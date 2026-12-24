<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import Button from '#lib/components/Button.svelte';
	import Card from '#lib/components/Card.svelte';
	import CheckField from '#lib/components/CheckField.svelte';
	import Chip from '#lib/components/Chip.svelte';
	import { getGame } from '#lib/games/index.ts';
	import { SalaSession } from '#lib/sala/session.svelte.ts';
	import SalaAguardando from '#lib/sala/ui/SalaAguardando.svelte';
	import SalaAnfitriaoFora from '#lib/sala/ui/SalaAnfitriaoFora.svelte';
	import SalaAviso from '#lib/sala/ui/SalaAviso.svelte';
	import SalaEntrada from '#lib/sala/ui/SalaEntrada.svelte';
	import SalaEspera from '#lib/sala/ui/SalaEspera.svelte';
	import SalaHeader from '#lib/sala/ui/SalaHeader.svelte';
	import SalaMembros from '#lib/sala/ui/SalaMembros.svelte';
	import SalaTrocarJogo from '#lib/sala/ui/SalaTrocarJogo.svelte';
	import { joinNames } from '#lib/utils/format.ts';
	import { askConfirm } from '#lib/utils/confirm.svelte.ts';
	import { screenIn, screenOut, settleTaps } from '#lib/utils/motion.ts';
	import CustomPairForm from './CustomPairForm.svelte';
	import PickList from './PickList.svelte';
	import type { ImpostorSalaAction, ImpostorSalaSettings, ImpostorSalaView, OrientedPair } from './types.ts';
	import { summarizeVotes } from './votes.ts';
	import WordPair from './WordPair.svelte';

	interface Props {
		/** "Jogar num celular só": a página troca para o modo de passar o celular. */
		onlocal: () => void;
	}

	let { onlocal }: Props = $props();

	const info = getGame('impostor');
	const session = new SalaSession<ImpostorSalaView>({
		gameId: 'impostor',
		route: resolve('impostor/'),
		minPlayers: info.minPlayers
	});

	type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
	/** Ação sem o turn, que vem da tela. */
	type Move = DistributiveOmit<ImpostorSalaAction, 'turn'>;

	const view = $derived(session.view);
	const memberCount = $derived(session.snapshot?.members.length ?? 0);
	/** Alguém de fora precisa de mais 3 recebendo palavra. */
	const canSitOut = $derived(memberCount > info.minPlayers);

	const roomSettings = $derived((session.snapshot?.settings as ImpostorSalaSettings | undefined) ?? null);
	/** Escolha do anfitrião que o servidor pode ainda não ter devolvido. */
	let knowsDraft = $state<boolean | null>(null);
	const impostorKnows = $derived(knowsDraft ?? roomSettings?.impostorKnows ?? false);
	// Quem perde o comando da sala larga a escolha: vale a do novo anfitrião.
	$effect(() => {
		if (!session.isHost) knowsDraft = null;
	});

	/** Anfitrião escolhendo quem fica de fora (tela só dele, antes de começar a rodada). */
	let pickingOut = $state(false);

	/** Passo de quem está de fora em 'choosing'. Vale só para o par na tela (o turn muda a cada par). */
	type OutStep = { turn: number; step: 'escrever' | 'impostor'; custom: OrientedPair | null };
	let outStepOn = $state<OutStep | null>(null);
	const outStep = $derived(
		outStepOn && view && outStepOn.turn === view.turn ? outStepOn : { step: 'par' as const, custom: null }
	);

	const screen = $derived.by(() => {
		const s = session.screen;
		if (pickingOut && (s === 'espera' || s === 'fim') && session.isHost) return 'quem-fica-de-fora';
		if (s === 'jogo' && view) {
			if (view.phase === 'choosing') return 'escolhendo';
			return view.phase === 'voting' ? 'votacao' : 'conversa';
		}
		if (s === 'fim' && view) return view.phase === 'cancelled' ? 'cancelada' : 'revelacao';
		return s;
	});

	/** Cada mudança da rodada (par novo, votação aberta, revelação) troca a tela. */
	const screenKey = $derived(
		view && (session.screen === 'jogo' || session.screen === 'fim')
			? `${screen}-${view.turn}-${screen === 'escolhendo' ? outStep.step : ''}`
			: screen
	);

	/** Quem recebe palavra e continua na rodada, na ordem de entrada. */
	const voters = $derived(view?.players.filter((p) => !p.out && !p.left) ?? []);
	const missingVotes = $derived(voters.filter((p) => !p.voted));
	const outPlayer = $derived(view?.players.find((p) => p.out) ?? null);

	// Seleção e "trocar voto" valem só para a tela em que foram tocados (o turn muda a cada passo da rodada).
	let pickedOn = $state<{ turn: number; id: string } | null>(null);
	const picked = $derived(pickedOn && view && pickedOn.turn === view.turn ? pickedOn.id : null);
	let changingOn = $state<number | null>(null);
	const changing = $derived(view !== null && changingOn === view.turn);

	onMount(() => session.mount());

	function nameOf(id: string | null): string {
		return view?.players.find((p) => p.id === id)?.name ?? '';
	}

	function act(move: Move) {
		if (!view) return;
		session.send({ ...move, turn: view.turn });
	}

	function pick(id: string) {
		if (view) pickedOn = { turn: view.turn, id };
	}

	function sendVote() {
		if (!picked) return;
		act({ type: 'vote', target: picked });
		pickedOn = null;
		changingOn = null;
	}

	async function revealNow() {
		const names = missingVotes.map((p) => p.name);
		const verb = names.length === 1 ? 'votou' : 'votaram';
		const ok = await askConfirm({
			title: 'Revelar agora?',
			text: `${joinNames(names)} ainda não ${verb}.`,
			accept: 'Revelar',
			key: () => `${view?.turn}/${view?.phase}`
		});
		if (ok) act({ type: 'reveal' });
	}

	function setImpostorKnows(knows: boolean) {
		knowsDraft = knows;
		session.sendRoom({ t: 'settings', settings: { outId: null, impostorKnows: knows } });
	}

	function startRound() {
		pickingOut = false;
		session.start({ outId: null, impostorKnows });
	}

	function startWithOut(id: string) {
		pickingOut = false;
		session.start({ outId: id, impostorKnows });
	}

	function goToStep(step: OutStep['step'], custom: OrientedPair | null) {
		if (view) outStepOn = { turn: view.turn, step, custom };
	}

	function deal(impostor: string | null) {
		act({ type: 'deal', custom: outStep.custom, impostor });
	}

	async function cancelRound() {
		const ok = await askConfirm({
			title: 'Cancelar a rodada?',
			accept: 'Cancelar rodada',
			cancel: 'Voltar',
			key: () => view?.turn
		});
		if (ok) act({ type: 'cancel' });
	}
</script>

<SalaHeader
	{session}
	title={info.name}
	color={info.color}
	confirmLeave={session.snapshot?.stage === 'playing' && view !== null && view.role !== 'watching'}
	leaveText="Você sai da rodada também."
>
	{#if session.client?.status === 'reconnecting'}
		<Chip color="orange">Reconectando…</Chip>
	{:else if view && session.snapshot && session.snapshot.stage !== 'lobby'}
		<Chip>Rodada {view.round}</Chip>
	{/if}
</SalaHeader>

{#snippet roundActions(first: boolean)}
	{#if session.isHost}
		<div class="actions">
			<CheckField
				checked={impostorKnows}
				label="Impostor sabe que é o impostor"
				hint="Ele não recebe palavra e tem que blefar."
				onchange={setImpostorKnows}
			/>
			<Button block disabled={memberCount < info.minPlayers} onclick={startRound}>
				{first ? 'Começar' : 'Próxima rodada'}
			</Button>
			{#if memberCount < info.minPlayers}
				<p class="hint">Precisa de pelo menos {info.minPlayers} pessoas. Mande o link pra galera.</p>
			{/if}
			<Button block variant="white" disabled={!canSitOut} onclick={() => (pickingOut = true)}>
				Alguém fica de fora
			</Button>
			{#if !canSitOut}
				<p class="hint">Precisa de 4 pessoas pra alguém ficar de fora.</p>
			{/if}
			{#if !first}
				<SalaTrocarJogo {session} />
			{/if}
		</div>
	{:else}
		<p class="lead">
			{first ? `Esperando ${session.hostName} começar.` : `Esperando ${session.hostName} começar a próxima.`}
		</p>
	{/if}
{/snippet}

{#snippet voteStatus(v: ImpostorSalaView)}
	<section class="block" aria-labelledby="voted-title">
		<h3 id="voted-title">Já votaram ({voters.length - missingVotes.length}/{voters.length})</h3>
		<ul class="rows">
			{#each voters as player (player.id)}
				<li class={['row', { voted: player.voted }]}>
					<span class="status" aria-hidden="true">{player.voted ? '✓' : '…'}</span>
					<span class="name">{player.name}</span>
					<span class="visually-hidden">{player.voted ? 'já votou' : 'ainda não votou'}</span>
					{#if session.isHost && player.id !== session.snapshot?.me}
						<Button variant="white" onclick={() => session.removeMember(player)}>Tirar</Button>
					{/if}
				</li>
			{/each}
		</ul>
		{#if v.phase === 'voting' && session.isHost && missingVotes.length > 0}
			<Button block variant="yellow" onclick={revealNow}>Revelar agora</Button>
		{/if}
	</section>
{/snippet}

{#snippet outCard(v: ImpostorSalaView)}
	<Card padding="xl">
		<div class="centered">
			<h2 class="title">Você tá de fora.</h2>
			<p class="lead">Impostor: <strong>{nameOf(v.impostorId)}</strong></p>
			<p><strong>{nameOf(v.starterId)}</strong> começa perguntando.</p>
			{#if v.impostorKnows}
				<Chip>Nessa rodada, o impostor sabe</Chip>
			{/if}
		</div>
		{#if v.pair}
			<WordPair pair={v.pair} />
		{/if}
	</Card>
{/snippet}

<div class="stage">
	{#key screenKey}
		<div class="screen" in:screenIn out:screenOut {@attach settleTaps}>
			{#if screen === 'inicio' || screen === 'codigo' || screen === 'nome' || screen === 'conectando' || screen === 'erro'}
				<SalaEntrada {session}>
					{#snippet intro()}
						<Card color={info.color} padding="xl">
							<p class="lead">
								Todo mundo recebe a mesma palavra. Menos um: o impostor. Cada um vê a sua no próprio celular.
							</p>
						</Card>
					{/snippet}
					{#snippet extra()}
						<Button block variant="white" onclick={onlocal}>Jogar num celular só</Button>
					{/snippet}
				</SalaEntrada>
			{:else if screen === 'espera'}
				<SalaEspera {session}>
					{#snippet actions()}
						{@render roundActions(true)}
					{/snippet}
				</SalaEspera>
			{:else if screen === 'quem-fica-de-fora' && session.snapshot}
				<section class="flow">
					<div class="intro">
						<h2 class="title">Quem fica de fora?</h2>
						<p class="soft">Essa pessoa vê as palavras e não joga a rodada.</p>
					</div>
					<PickList
						items={session.snapshot.members.map((m) => ({ id: m.id, label: m.name }))}
						onpick={startWithOut}
					/>
					<SalaAviso {session} />
					<Button block variant="white" onclick={() => (pickingOut = false)}>Cancelar</Button>
				</section>
			{:else if screen === 'escolhendo' && view}
				<section class="flow">
					<SalaAnfitriaoFora {session} />
					{#if view.role !== 'out'}
						<Card color={info.color} padding="xl">
							<p class="title">{outPlayer?.name ?? ''} tá escolhendo {view.impostorKnows ? 'a palavra' : 'o par'}.</p>
						</Card>
						<SalaAviso {session} />
						{#if session.isHost}
							<Button block variant="white" onclick={cancelRound}>Cancelar rodada</Button>
						{/if}
					{:else if outStep.step === 'par' && view.pair}
						<Card color={info.color} padding="xl">
							<div class="centered">
								<h2 class="title">{view.impostorKnows ? 'Essa palavra serve?' : 'Esse par serve?'}</h2>
								<p>Só você tá vendo. {view.impostorKnows ? 'Se for ruim, troque. O impostor fica sem palavra.' : 'Se for ruim, troque.'}</p>
							</div>
							<WordPair pair={view.pair} />
						</Card>
						<SalaAviso {session} />
						<div class="actions">
							<Button block onclick={() => goToStep('impostor', null)}>{view.impostorKnows ? 'Usar essa palavra' : 'Usar esse par'}</Button>
							<Button block variant="white" onclick={() => act({ type: 'draw' })}>{view.impostorKnows ? 'Outra palavra' : 'Outro par'}</Button>
							<Button block variant="white" onclick={() => goToStep('escrever', null)}>{view.impostorKnows ? 'Escrever a minha' : 'Escrever o meu'}</Button>
							<Button block variant="white" onclick={() => act({ type: 'cancel' })}>Cancelar</Button>
						</div>
					{:else if outStep.step === 'escrever'}
						<div class="intro">
							<h2 class="title">{view.impostorKnows ? 'Escreva a palavra' : 'Escreva o par'}</h2>
							<p class="soft">{view.impostorKnows ? 'O impostor não vai ver.' : 'Parecidas, mas não iguais. Tipo Messi e CR7.'}</p>
						</div>
						<CustomPairForm single={view.impostorKnows} onsubmit={(pair) => goToStep('impostor', pair)} />
						<SalaAviso {session} />
						<Button block variant="white" onclick={() => act({ type: 'cancel' })}>Cancelar</Button>
					{:else if outStep.step === 'impostor'}
						<div class="intro">
							<h2 class="title">Quem vai ser o impostor?</h2>
							<p class="soft">Sorteie ou escolha alguém.</p>
						</div>
						<Button block variant={picked ? 'white' : 'pink'} onclick={() => deal(null)}>Sortear</Button>
						<PickList items={voters.map((p) => ({ id: p.id, label: p.name }))} selected={picked} onpick={pick} />
						{#if picked}
							{@const chosen = picked}
							<Button block onclick={() => deal(chosen)}>Começar com {nameOf(chosen)} de impostor</Button>
						{/if}
						<SalaAviso {session} />
						<Button block variant="white" onclick={() => act({ type: 'cancel' })}>Cancelar</Button>
					{/if}
				</section>
			{:else if screen === 'aguardando'}
				<SalaAguardando {session} text="Rodada em andamento. Você entra na próxima." />
			{:else if screen === 'conversa' && view}
				<section class="flow">
					<SalaAnfitriaoFora {session} />
					{#if view.role === 'player'}
						<!-- Só a palavra muda. Quem é o impostor só aparece para ele mesmo, e com a opção ligada. -->
						<Card padding="xl">
							<div class="centered">
								{#if view.isImpostor}
									<p class="big">Você é o impostor</p>
									<p class="lead">Descubra a palavra sem se entregar.</p>
								{:else}
									<p class="label">Sua palavra</p>
									<p class="big">{view.myWord}</p>
									{#if view.impostorKnows}
										<Chip>Nessa rodada, o impostor sabe</Chip>
									{/if}
								{/if}
								<p class="lead"><strong>{nameOf(view.starterId)}</strong> começa perguntando.</p>
								{#if outPlayer}
									<Chip>{outPlayer.name} tá de fora nessa</Chip>
								{/if}
							</div>
						</Card>
					{:else if view.role === 'out'}
						{@render outCard(view)}
					{/if}
					<SalaAviso {session} />
					{#if session.isHost}
						<Button block onclick={() => act({ type: 'open-vote' })}>Hora de votar</Button>
					{:else}
						<p class="soft">Perguntem, desconfiem e, quando a galera topar, {session.hostName} abre a votação.</p>
					{/if}
				</section>
			{:else if screen === 'votacao' && view}
				<section class="flow">
					<SalaAnfitriaoFora {session} />
					{#if view.role === 'player'}
						{#if view.myVote !== null && !changing}
							<Card color="teal" padding="md">
								<p class="strong">Você votou em {nameOf(view.myVote)}.</p>
							</Card>
							<Button block variant="white" onclick={() => (changingOn = view.turn)}>Trocar voto</Button>
						{:else}
							<div class="intro">
								<h2 class="title">Quem é o impostor?</h2>
								<p class="soft">Ninguém vê seu voto até revelar.</p>
							</div>
							<PickList
								items={voters.map((p) => ({
									id: p.id,
									label: p.id === session.snapshot?.me ? `${p.name} (você)` : p.name
								}))}
								selected={picked}
								onpick={pick}
							/>
							{#if picked}
								<Button block onclick={sendVote}>Votar em {nameOf(picked)}</Button>
							{/if}
						{/if}
					{:else if view.role === 'out'}
						{@render outCard(view)}
					{/if}
					<SalaAviso {session} />
					{@render voteStatus(view)}
				</section>
			{:else if screen === 'revelacao' && view && view.pair}
				{@const summary = summarizeVotes(view.players, view.votes ?? {}, view.impostorId)}
				{@const impostor = view.players.find((p) => p.id === view.impostorId)}
				{@const hasVotes = Object.keys(view.votes ?? {}).length > 0}
				<section class="flow">
					<SalaAnfitriaoFora {session} />
					<Card color={info.color} padding="xl">
						<div class="centered">
							<p class="label">O impostor era</p>
							<p class="big">{impostor?.name ?? ''}</p>
							{#if impostor?.left}
								<p class="lead">{impostor.name} saiu.</p>
							{/if}
						</div>
						<WordPair pair={view.pair} />
					</Card>
					{#if outPlayer}
						<p class="soft">{outPlayer.name} ficou de fora e escolheu {view.impostorKnows ? 'a palavra' : 'o par'}.</p>
					{/if}
					{#if hasVotes}
						<ol class="cards">
							{#each summary.cards as card (card.id)}
								<Card as="li" padding="md">
									<div class="vote-head">
										<span class="name">{card.name}</span>
										{#if card.impostor}<Chip color="yellow">impostor</Chip>{/if}
										{#if card.left}<Chip>saiu</Chip>{/if}
										<span class="count">
											{card.voters.length === 1 ? '1 voto' : `${card.voters.length} votos`}
										</span>
									</div>
									{#if card.voters.length > 0}
										<div class="voters">
											{#each card.voters as voter (voter)}
												<Chip>{voter}</Chip>
											{/each}
										</div>
									{/if}
								</Card>
							{/each}
						</ol>
						{#if summary.missing.length > 0}
							<p class="soft">Não votou: {joinNames(summary.missing)}</p>
						{/if}
					{/if}
					<SalaAviso {session} />
					{@render roundActions(false)}
					<SalaMembros {session} />
				</section>
			{:else if screen === 'cancelada'}
				<section class="flow">
					<SalaAnfitriaoFora {session} />
					<Card color={info.color} padding="xl">
						<p class="title">Rodada cancelada.</p>
					</Card>
					<SalaAviso {session} />
					{@render roundActions(false)}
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

	.centered {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--space-3);
		text-align: center;
	}

	.intro {
		display: grid;
		gap: var(--space-2);
	}

	.title {
		font-size: var(--text-2xl);
		font-weight: 700;
		line-height: 1.1;
	}

	.label {
		font-size: var(--text-sm);
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.06em;
	}

	.big {
		max-width: 100%;
		font-size: var(--text-display);
		font-weight: 700;
		line-height: 1;
		overflow-wrap: anywhere;
	}

	.lead {
		font-size: var(--text-lg);
		font-weight: 500;
	}

	.strong {
		font-weight: 700;
	}

	/* Texto secundário sobre o fundo da página. */
	.soft,
	.hint {
		color: var(--ink-soft);
		font-size: var(--text-sm);
	}

	.actions .hint {
		text-align: center;
	}

	h3 {
		font-size: var(--text-lg);
	}

	/* minmax(0, 1fr): sem isso a trilha cresce até o nome inteiro (nowrap) e a linha passa da tela. */
	.block {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-3);
	}

	.rows,
	.cards {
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

	/* Já votou: verde, para quem falta (branco) saltar aos olhos. */
	.row.voted {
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

	.vote-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
	}

	.vote-head .name {
		font-size: var(--text-lg);
		font-weight: 700;
	}

	.count {
		font-weight: 700;
		white-space: nowrap;
	}

	.voters {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1);
	}
</style>
