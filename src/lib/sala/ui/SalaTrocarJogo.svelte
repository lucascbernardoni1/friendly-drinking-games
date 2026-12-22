<script lang="ts">
	import Button from '#lib/components/Button.svelte';
	import Chip from '#lib/components/Chip.svelte';
	import { formatPlayerRange, games, isAvailable, type GameInfo } from '#lib/games/index.ts';
	import { settleTaps } from '#lib/utils/motion.ts';
	import { isRoomGameId, type RoomGameId } from '../protocol.ts';
	import type { SalaSession } from '../session.svelte.ts';

	interface Props {
		session: SalaSession<unknown>;
	}

	let { session }: Props = $props();

	let open = $state(false);

	const canSwitch = $derived(
		session.isHost && session.snapshot !== null && session.snapshot.stage !== 'playing'
	);
	const memberCount = $derived(session.snapshot?.members.length ?? 0);

	type RoomGameEntry = Extract<(typeof games)[number], { id: RoomGameId }>;

	/** Outros jogos que rodam em sala, na mesma ordem da home. */
	const options = $derived(
		games.filter(
			(g): g is RoomGameEntry => isAvailable(g) && isRoomGameId(g.id) && g.id !== session.gameId
		)
	);

	function minForRoom(game: GameInfo): number {
		return Math.max(2, game.minPlayers);
	}

	function choose(gameId: RoomGameId) {
		if (session.switchGame(gameId)) open = false;
	}

	/** Toque fora do dialog (no fundo escuro) fecha. Toque dentro, mesmo sem acertar um filho, não. */
	function closeOnBackdrop(event: MouseEvent & { currentTarget: HTMLDialogElement }) {
		const dialog = event.currentTarget;
		if (event.target !== dialog) return;
		const r = dialog.getBoundingClientRect();
		const inside =
			event.clientX >= r.left &&
			event.clientX <= r.right &&
			event.clientY >= r.top &&
			event.clientY <= r.bottom;
		if (!inside) dialog.close();
	}
</script>

{#if canSwitch && options.length > 0 && session.snapshot}
	<Button block variant="white" onclick={() => (open = true)}>Trocar de jogo</Button>

	{#if open}
		<!-- Esc e o gesto de voltar fecham pelo próprio <dialog>; o clique só cobre o fundo. -->
		<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
		<dialog
			class="picker"
			aria-labelledby="switch-game-title"
			{@attach (dialog) => dialog.showModal()}
			onclose={() => (open = false)}
			onclick={closeOnBackdrop}
		>
			<div class="picker-body" {@attach settleTaps}>
				<header class="head">
					<h2 id="switch-game-title">Trocar de jogo</h2>
					<p class="hint">Todo mundo continua na sala <strong>{session.snapshot.code}</strong>.</p>
				</header>

				<ul class="list">
					{#each options as game (game.id)}
						{@const minPlayers = minForRoom(game)}
						<li>
							<button type="button" class={['game-btn', game.color]} onclick={() => choose(game.id)}>
								<span class="icon" aria-hidden="true">
									<img src={game.icon} alt="" width="128" height="128" />
								</span>
								<span class="info">
									<span class="name">{game.name}</span>
									<span class="desc">{game.description}</span>
									<span class="tags">
										<Chip color="white">{formatPlayerRange({ minPlayers, maxPlayers: game.maxPlayers })}</Chip>
										{#if memberCount < minPlayers}
											<Chip color="orange">faltam {minPlayers - memberCount}</Chip>
										{/if}
									</span>
								</span>
							</button>
						</li>
					{/each}
				</ul>

				<form method="dialog">
					<Button block variant="white" type="submit">Cancelar</Button>
				</form>
			</div>
		</dialog>
	{/if}
{/if}

<style>
	.picker {
		width: min(100% - 2 * var(--space-4), var(--content-width));
		max-width: none;
		max-height: min(100dvh - 2 * var(--space-4), 48rem);
		margin: auto;
		padding: 0;
		overflow: hidden;
		background: var(--white);
		border: var(--border);
		border-radius: var(--radius);
		box-shadow: var(--shadow-lg);
		color: var(--ink);
	}

	.picker::backdrop {
		background: color-mix(in srgb, var(--ink) 60%, transparent);
	}

	@media (prefers-reduced-motion: no-preference) {
		.picker {
			animation: picker-in 200ms ease-out;
		}

		@keyframes picker-in {
			from {
				opacity: 0;
				transform: translateY(16px);
			}
		}
	}

	.picker-body {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
		max-height: min(100dvh - 2 * var(--space-4), 48rem);
		padding: var(--space-4);
		overflow-y: auto;
	}

	.head {
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
	}

	h2 {
		font-size: var(--text-xl);
	}

	.hint {
		color: var(--ink-soft);
		font-size: var(--text-sm);
	}

	.list {
		display: grid;
		gap: var(--space-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.game-btn {
		display: flex;
		align-items: flex-start;
		gap: var(--space-3);
		width: 100%;
		min-height: var(--tap-size);
		padding: var(--space-3);
		background: var(--btn-bg);
		border: var(--border);
		border-radius: var(--radius);
		box-shadow: var(--shadow-sm);
		color: var(--ink);
		text-align: left;
		cursor: pointer;
	}

	.pink {
		--btn-bg: var(--pink);
	}

	.yellow {
		--btn-bg: var(--yellow);
	}

	.blue {
		--btn-bg: var(--blue);
	}

	.teal {
		--btn-bg: var(--teal);
	}

	.orange {
		--btn-bg: var(--orange);
	}

	@media (prefers-reduced-motion: no-preference) {
		.game-btn {
			transition:
				transform 80ms ease,
				box-shadow 80ms ease;
		}

		@media (hover: hover) {
			.game-btn:hover {
				transform: translate(-1px, -1px);
				box-shadow: var(--shadow-md);
			}
		}

		.game-btn:active {
			transform: translate(2px, 2px);
			box-shadow: none;
		}
	}

	.icon {
		display: grid;
		place-items: center;
		flex-shrink: 0;
		width: 2.75rem;
		height: 2.75rem;
		background: var(--white);
		border: var(--border-thin);
		border-radius: var(--radius);
	}

	.icon img {
		width: 78%;
		height: 78%;
		object-fit: contain;
	}

	.info {
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
		flex: 1;
		min-width: 0;
	}

	.name {
		font-size: var(--text-lg);
		font-weight: 700;
		line-height: 1.15;
	}

	.desc {
		font-size: var(--text-sm);
		font-weight: 500;
		line-height: 1.3;
	}

	.tags {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		margin-top: var(--space-1);
	}
</style>
