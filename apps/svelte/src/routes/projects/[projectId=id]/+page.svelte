<script lang="ts">
	import { resolve } from '$app/paths';
	import { priorityLabel, statusLabel } from '#lib/labels.js';
	import { toSearchString } from '#lib/task-query.js';
	import TaskFilters from './TaskFilters.svelte';
	import type { PageProps } from './$types';

	// data には、この +page.server.ts の load の結果と、レイアウトの load の結果（project）がまとめて入る
	let { data, params }: PageProps = $props();

	const filtered = $derived(
		data.query.status !== undefined ||
			data.query.assigneeId !== undefined ||
			data.query.q !== undefined
	);
	// ページ送りのリンク。絞り込みと並べ替えはそのままにページだけを変える
	const pageHref = (n: number) =>
		resolve(
			`/projects/[projectId=id]${toSearchString({ ...data.query, page: n > 1 ? n : undefined })}`,
			{ projectId: params.projectId }
		);
</script>

<TaskFilters projectId={params.projectId} members={data.project.members} query={data.query} />

<section>
	<div class="mb-2 flex items-center justify-between">
		<h2 class="font-semibold">タスク（{data.tasks.total} 件）</h2>
		<a
			href={resolve('/projects/[projectId=id]/tasks/new', { projectId: params.projectId })}
			class="text-sm underline"
		>
			タスクを作る
		</a>
	</div>
	{#if data.tasks.items.length === 0}
		<p>
			{data.tasks.total > 0
				? 'このページにはタスクがありません'
				: filtered
					? '条件に合うタスクはありません'
					: 'タスクはまだありません'}
		</p>
	{:else}
		<ul class="divide-y rounded border">
			{#each data.tasks.items as task (task.id)}
				<li class="flex justify-between gap-4 p-3">
					<a
						href={resolve('/projects/[projectId=id]/tasks/[taskId=id]', {
							projectId: params.projectId,
							taskId: task.id
						})}
						class="underline"
					>
						{task.title}
					</a>
					<span class="shrink-0 text-sm text-gray-600">
						{statusLabel[task.status]}・{priorityLabel[task.priority]}{task.dueAt
							? `・${task.dueAt}`
							: ''}{task.assignee ? `・${task.assignee.name}` : ''}
					</span>
				</li>
			{/each}
		</ul>
	{/if}
	{#if data.tasks.totalPages > 1}
		<!-- data-sveltekit-reset="false": ページを変えてもスクロールとフォーカスをそのままにする -->
		<nav
			aria-label="ページ送り"
			class="mt-3 flex items-center gap-4 text-sm"
			data-sveltekit-reset="false"
		>
			{#if data.tasks.page > 1}
				<a href={pageHref(data.tasks.page - 1)} class="underline">前へ</a>
			{:else}
				<span class="text-gray-400">前へ</span>
			{/if}
			<span>{data.tasks.page} / {data.tasks.totalPages} ページ</span>
			{#if data.tasks.page < data.tasks.totalPages}
				<a href={pageHref(data.tasks.page + 1)} class="underline">次へ</a>
			{:else}
				<span class="text-gray-400">次へ</span>
			{/if}
		</nav>
	{/if}
</section>
