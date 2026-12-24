<script lang="ts">
	import { resolve } from '$app/paths';
	import Card from '#lib/components/Card.svelte';
	import Chip from '#lib/components/Chip.svelte';
	import GameHeader from '#lib/components/GameHeader.svelte';
	import { getGame } from '#lib/games/index.ts';
	import { news } from '#lib/novidades/logic.ts';
	import { NEWS_TYPES } from '#lib/novidades/types.ts';
	import { pageTitle } from '#lib/site.ts';
	import { formatAsOf } from '#lib/utils/format.ts';
</script>

<svelte:head>
	<title>{pageTitle('Novidades')}</title>
</svelte:head>

<GameHeader title="Novidades" color="yellow" />

<div class="days">
	{#each news as day (day.date)}
		<Card as="section" aria-labelledby="dia-{day.date}">
			<h2 id="dia-{day.date}"><time datetime={day.date}>{formatAsOf(day.date)}</time></h2>
			<ul>
				{#each day.items as item, i (i)}
					{@const type = NEWS_TYPES[item.type]}
					<li>
						<div class="head">
							<Chip color={type.color}>{type.label}</Chip>
							{#if item.game}
								{@const game = getGame(item.game)}
								<a href={resolve(game.route)}>{game.name}</a>
							{/if}
						</div>
						<p>{item.text}</p>
					</li>
				{/each}
			</ul>
		</Card>
	{/each}
</div>

<style>
	.days {
		display: grid;
		gap: var(--space-5);
		width: 100%;
		max-width: var(--content-width);
		margin-inline: auto;
	}

	h2 {
		font-size: var(--text-lg);
	}

	ul {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		padding-block: var(--space-3);
		border-top: var(--border-thin);
	}

	li:last-child {
		padding-bottom: 0;
	}

	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		column-gap: var(--space-3);
		min-height: var(--tap-size);
	}

	a {
		display: inline-flex;
		align-items: center;
		min-height: var(--tap-size);
		color: var(--ink);
		font-weight: 700;
	}
</style>
