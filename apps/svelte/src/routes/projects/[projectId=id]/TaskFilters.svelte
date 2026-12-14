<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { taskSortKeys, taskStatuses } from 'api/client';
	import { sortLabel, statusLabel } from '#lib/labels.js';
	import { parseTaskQuery, toSearchString, type TaskQuery } from '#lib/task-query.js';

	// 絞り込みのフォーム。<form method="get"> は JS なしでも普通の GET のフォームとして動く。
	// JS が動いた後は送信を止めて、goto で URL の検索パラメータだけを変える（+page.server.ts の load が動き直す）
	let {
		projectId,
		members,
		query
	}: { projectId: number; members: { id: string; name: string }[]; query: TaskQuery } = $props();

	// キーワードを打ち終わってから URL を変えるまでの待ち時間
	const debounceMs = 300;

	let form: HTMLFormElement;
	let timer: ReturnType<typeof setTimeout> | undefined;

	// キーワードは defaultValue（最初の値）だけを渡す。value={query.q} にすると、URL が変わるたびに
	// 入力中の文字まで書き換わるため。戻る・進むやページ送りで URL が変わったら、ここで合わせる
	$effect(() => {
		const values = {
			q: query.q ?? '',
			status: query.status ?? '',
			assigneeId: query.assigneeId ?? '',
			sort: query.sort ?? 'createdAt',
			order: query.order ?? 'desc'
		};
		for (const [name, value] of Object.entries(values)) {
			const field = form.elements.namedItem(name) as HTMLInputElement | null;
			if (field && document.activeElement !== field) field.value = value;
		}
	});

	$effect(() => () => clearTimeout(timer));

	// フォームの今の値から検索パラメータを作る。空の項目と既定値は URL に出さず、1 ページ目に戻す
	function apply() {
		clearTimeout(timer);
		const values = [...new FormData(form)].map(([key, value]) => [
			key,
			typeof value === 'string' ? value : ''
		]);
		const next = parseTaskQuery(new URLSearchParams(values));
		const search = toSearchString({ ...next, page: undefined });
		// resolve はルート ID の後ろに検索パラメータを付けられる。
		// replace: 文字を打つたびに履歴を増やさない。reset: false でスクロールとフォーカスをそのままにする
		void goto(resolve(`/projects/[projectId=id]${search}`, { projectId }), {
			replace: true,
			reset: false
		});
	}
</script>

<form
	bind:this={form}
	method="get"
	role="search"
	class="mb-4 flex flex-wrap items-end gap-3 text-sm"
	onsubmit={(event) => {
		event.preventDefault();
		apply();
	}}
	onchange={(event) => {
		if ((event.target as HTMLElement).getAttribute('name') !== 'q') apply();
	}}
	oninput={(event) => {
		if ((event.target as HTMLElement).getAttribute('name') === 'q') {
			clearTimeout(timer);
			timer = setTimeout(apply, debounceMs);
		}
	}}
>
	<label class="flex flex-col gap-1">
		キーワード
		<input
			type="search"
			name="q"
			defaultValue={query.q ?? ''}
			maxlength="100"
			class="rounded border px-2 py-1"
		/>
	</label>
	<label class="flex flex-col gap-1">
		ステータス
		<select name="status" class="rounded border px-2 py-1">
			<option value="">すべて</option>
			{#each taskStatuses as status (status)}
				<option value={status} selected={status === query.status}>
					{statusLabel[status]}
				</option>
			{/each}
		</select>
	</label>
	<label class="flex flex-col gap-1">
		担当者
		<select name="assigneeId" class="rounded border px-2 py-1">
			<option value="">すべて</option>
			{#each members as member (member.id)}
				<option value={member.id} selected={member.id === query.assigneeId}>
					{member.name}
				</option>
			{/each}
		</select>
	</label>
	<label class="flex flex-col gap-1">
		並べ替え
		<select name="sort" class="rounded border px-2 py-1">
			{#each taskSortKeys as key (key)}
				<option value={key} selected={key === (query.sort ?? 'createdAt')}>
					{sortLabel[key]}
				</option>
			{/each}
		</select>
	</label>
	<label class="flex flex-col gap-1">
		順
		<select name="order" class="rounded border px-2 py-1">
			<option value="desc">降順</option>
			<option value="asc" selected={query.order === 'asc'}>昇順</option>
		</select>
	</label>
	<button type="submit" class="rounded border px-3 py-1">絞り込む</button>
</form>
