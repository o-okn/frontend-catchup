<script lang="ts">
	import LabCard from './LabCard.svelte';

	// API を呼ばない実験のページ。load を書かないので、ログインは要らない
	const ORANGE = '#b45309';
	const PURPLE = '#7c3aed';
	const cards = [1, 2, 3].map((id) => ({ id, label: `カード ${id}` }));

	let selected = $state(1);
	let accent = $state(ORANGE);
	const select = (id: number) => (selected = id);
</script>

<svelte:head>
	<title>スタイリングの実験 | SvelteKit</title>
</svelte:head>

<main data-testid="lab-styling">
	<h1 class="title" data-testid="page-title">スタイリングの実験（SvelteKit）</h1>
	<p>
		親と子の両方に .title と .meta がある。コンポーネントの &lt;style&gt;
		は既定でそのコンポーネントの中だけに効く（docs/14-styling.md）。
	</p>
	<p class="meta" data-testid="page-meta">親の .meta（子と同じクラス名。親はスタイルを書かない）</p>
	<p class="lab-note note" data-testid="global-vs-component">
		グローバルの .lab-note とコンポーネントの .note を両方当てた段落
	</p>
	<p class="note text-red-700" data-testid="tailwind-vs-component">
		Tailwind の text-red-700 とコンポーネントの .note を両方当てた段落
	</p>
	<p>
		<!-- class: ディレクティブ（5.16 より前の書き方。今は class 属性のオブジェクトが勧め） -->
		<button
			type="button"
			class="accent"
			class:purple={accent === PURPLE}
			data-testid="accent"
			onclick={() => (accent = accent === ORANGE ? PURPLE : ORANGE)}
		>
			強調の色を切り替える（今: {accent === ORANGE ? '橙' : '紫'}）
		</button>
	</p>
	<div class="cards">
		{#each cards as card (card.id)}
			<LabCard
				id={card.id}
				label={card.label}
				selected={selected === card.id}
				{accent}
				onselect={select}
			/>
		{/each}
	</div>
</main>

<style>
	main {
		max-width: 48rem;
		margin: 0 auto;
		padding: 1rem;
	}

	/* 子の LabCard にも .title があるが、こちらは親の要素にしか当たらない */
	.title {
		color: #1d4ed8;
		font-size: 1.5rem;
		font-weight: 700;
	}

	.note {
		color: #4b5563;
	}

	.accent {
		border: 1px solid #d1d5db;
		padding: 0.25rem 0.5rem;
	}

	.accent.purple {
		border-color: #7c3aed;
	}

	.cards {
		display: grid;
		gap: 0.5rem;
	}

	/* 子へ届かせる: .cards（このコンポーネントの要素）の中の .meta なら、どのコンポーネントのものでも */
	.cards :global(.meta) {
		text-decoration: underline;
	}

	/* グローバル: スコープのクラスを付けずにそのまま出る */
	:global(.lab-note) {
		color: #b91c1c;
		font-style: italic;
	}
</style>
