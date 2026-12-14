<script lang="ts">
	import { resolve } from '$app/paths';
	import { refreshAll } from '$app/navigation';
	import { priorityLabel, statusLabel } from '#lib/labels.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// ストリーミングした Promise の失敗は、サーバーで { message } の形にされて届く（Error ではない）
	const messageOf = (error: unknown): string =>
		error && typeof error === 'object' && 'message' in error
			? String(error.message)
			: String(error);
</script>

<article>
	<a
		href={resolve('/projects/[projectId=id]', { projectId: data.task.projectId })}
		class="text-sm underline"
	>
		タスクの一覧へ
	</a>
	<h2 class="mt-2 text-xl font-bold">{data.task.title}</h2>
	<dl class="mt-2 grid grid-cols-[auto_1fr] gap-x-4 text-sm">
		<dt>ステータス</dt>
		<dd>{statusLabel[data.task.status]}</dd>
		<dt>優先度</dt>
		<dd>{priorityLabel[data.task.priority]}</dd>
		<dt>担当</dt>
		<dd>{data.task.assignee?.name ?? 'なし'}</dd>
		<dt>期限</dt>
		<dd>{data.task.dueAt ?? 'なし'}</dd>
		<dt>タグ</dt>
		<dd>{data.task.tags.map((tag) => tag.name).join('、') || 'なし'}</dd>
	</dl>
	{#if data.task.body}
		<p class="mt-4 whitespace-pre-wrap">{data.task.body}</p>
	{/if}
</article>

<section class="mt-6">
	{#await data.comments}
		<p>コメントを読み込み中…</p>
	{:then comments}
		<h3 class="mb-2 font-semibold">コメント（{comments.length} 件）</h3>
		{#if comments.length === 0}
			<p class="text-sm text-gray-600">コメントはまだありません</p>
		{:else}
			<ul class="space-y-2">
				{#each comments as comment (comment.id)}
					<li class="rounded border p-2">
						<p class="text-sm text-gray-600">{comment.author.name}</p>
						<p class="whitespace-pre-wrap">{comment.body}</p>
					</li>
				{/each}
			</ul>
		{/if}
	{:catch err}
		<p role="alert" class="text-red-600">
			コメントを読み込めませんでした: {messageOf(err)}
			<!-- このページの load が動き直し、新しい Promise が届く -->
			<button type="button" class="ml-2 underline" onclick={() => refreshAll()}>もう一度</button>
		</p>
	{/await}
</section>
