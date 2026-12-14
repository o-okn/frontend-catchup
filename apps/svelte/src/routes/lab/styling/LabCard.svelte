<script lang="ts">
	let {
		id,
		label,
		selected,
		accent,
		onselect
	}: {
		id: number;
		label: string;
		selected: boolean;
		accent: string;
		onselect: (id: number) => void;
	} = $props();
</script>

<!-- class はオブジェクト・配列で書ける（Svelte 5.16 から）。style: は 1 つのプロパティだけを束縛する -->
<button
	type="button"
	class={['card', { selected }]}
	style:border-color={selected ? accent : undefined}
	data-testid="card"
	aria-pressed={selected}
	onclick={() => onselect(id)}
>
	<h2 class="title" data-testid="card-title">{label}</h2>
	<small class="meta" data-testid="card-meta">子の .meta</small>
</button>

<style>
	/* 既定でこのコンポーネントの中だけに効く（コンパイラが .svelte-xxxx のクラスを足す） */
	.card {
		display: block;
		border: 2px solid #d1d5db;
		background: #fff;
		padding: 0.5rem 1rem;
		text-align: left;
	}

	.card.selected {
		background: #fef3c7;
	}

	.title {
		margin: 0;
		color: #15803d;
		font-size: 1rem;
		font-weight: 600;
	}

	.meta {
		font-size: 0.75rem;
		color: #6b7280;
	}
</style>
