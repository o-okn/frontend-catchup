<script lang="ts">
	import { onMount } from 'svelte';
	import LabTaskRow from './LabTaskRow.svelte';
	import { count, initialTasks, report, run } from './lab';

	// API を呼ばない実験のページ。load で requireUser を呼ばないので、ログインは要らない。
	// この <script> は最初に 1 回だけ動く。状態が変わっても動かない
	count('page');

	// 配列とオブジェクトは深い Proxy になる。task.done への代入を、それを読んでいる所にだけ知らせる
	let tasks = $state(initialTasks());
	let counter = $state(0);

	const toggle = (id: number) => {
		const task = tasks.find((t) => t.id === id);
		if (task) task.done = !task.done;
	};

	// 読んだ値（各 task.done）が変わったときだけ計算し直す
	const completed = $derived.by(() => {
		count('derived');
		return tasks.filter((task) => task.done).length;
	});

	// ブラウザでだけ、DOM の更新の後に動く。completed が変わったときだけもう一度動く
	$effect(() => {
		count('effect');
		document.title = `完了 ${completed} 件 | リアクティビティ`;
	});

	onMount(() => report('最初の描画'));

	const onRowToggle = (id: number) => run(`タスク ${id} の切り替え`, () => toggle(id));
</script>

<main class="mx-auto w-full max-w-3xl p-8">
	<h1 class="mb-2 text-2xl font-bold">リアクティビティの実験（SvelteKit）</h1>
	<p class="mb-2 text-sm text-gray-600">
		1 件を切り替えたとき、何が何回動いたかを数える。数は直前の操作のもの。page: ページの
		&lt;script&gt; の実行、rows: 行のチェックボックスの checked の更新（effect）、derived: 完了数の
		$derived、effect: タイトルを書き換える $effect。
	</p>
	<p data-testid="completed">完了 {completed} / {tasks.length}</p>
	<p class="flex gap-2">
		<button
			type="button"
			id="toggle"
			class="rounded border px-2 py-1"
			onclick={() => run('タスク 1 の切り替え', () => toggle(1))}
		>
			タスク 1 を切り替える
		</button>
		<button
			type="button"
			id="increment"
			class="rounded border px-2 py-1"
			onclick={() => run('関係ないカウンター', () => counter++)}
		>
			関係ないカウンター: {counter}
		</button>
	</p>
	<pre id="lab-counts" aria-live="polite" class="my-2 bg-gray-100 p-2"></pre>
	<ul class="columns-4 text-sm">
		{#each tasks as task (task.id)}
			<LabTaskRow {task} ontoggle={onRowToggle} />
		{/each}
	</ul>
</main>
