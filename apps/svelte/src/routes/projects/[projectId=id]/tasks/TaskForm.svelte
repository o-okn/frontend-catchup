<script lang="ts">
	import { taskPriorities, taskStatuses } from 'api/client';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { priorityLabel, statusLabel } from '#lib/labels.js';
	import type { FormFailure, TaskField } from '#lib/task-form.js';

	type Member = { id: string; name: string };
	type Task = {
		id: number;
		title: string;
		body: string;
		status: string;
		priority: string;
		dueAt: string | null;
		assignee: { id: string } | null;
	};

	// タスクの作成と編集のフォーム。<form method="POST"> は同じページの action（+page.server.ts）に送る。
	// use:enhance は JS が動いていれば fetch で送り、JS なしならブラウザの普通の POST のまま
	let {
		members,
		task,
		failure,
		projectId
	}: {
		members: Member[];
		task?: Task;
		// action が fail() で返したもの（page の form）
		failure?: FormFailure | null;
		projectId: number;
	} = $props();

	let pending = $state(false);

	// 失敗して戻ったときは送った値、そうでなければ今のタスクの値
	const initial = (name: TaskField, fallback: string) => failure?.values?.[name] ?? fallback;
	const errorOf = (name: TaskField) => failure?.fieldErrors[name];
</script>

{#snippet fieldError(name: TaskField)}
	{#if errorOf(name)}
		<span id="{name}-error" class="text-sm text-red-700">{errorOf(name)}</span>
	{/if}
{/snippet}

<form
	method="POST"
	class="flex flex-col gap-3"
	use:enhance={({ cancel }) => {
		// 送っている間は送らない（二重送信の防止）。disabled は次の描画まで効かないので、ここで同期的に止める
		if (pending) return cancel();
		pending = true;
		return async ({ update }) => {
			// 成功（redirect）なら詳細へ移り、失敗（fail）なら form にエラーが入る。
			// 失敗したときに入力が消えないよう reset しない（値は failure.values から入れ直す）
			await update({ reset: false });
			pending = false;
		};
	}}
>
	<div class="flex flex-col gap-1">
		<label class="flex flex-col gap-1">
			タイトル
			<input
				name="title"
				required
				value={initial('title', task?.title ?? '')}
				class="rounded border px-2 py-1"
				aria-invalid={errorOf('title') ? true : undefined}
				aria-describedby={errorOf('title') ? 'title-error' : undefined}
			/>
		</label>
		{@render fieldError('title')}
	</div>
	<div class="flex flex-col gap-1">
		<label class="flex flex-col gap-1">
			本文
			<textarea
				name="body"
				rows="4"
				value={initial('body', task?.body ?? '')}
				class="rounded border px-2 py-1"
				aria-invalid={errorOf('body') ? true : undefined}
				aria-describedby={errorOf('body') ? 'body-error' : undefined}></textarea>
		</label>
		{@render fieldError('body')}
	</div>
	<div class="flex flex-wrap gap-3">
		<div class="flex flex-col gap-1">
			<label class="flex flex-col gap-1">
				ステータス
				<select
					name="status"
					value={initial('status', task?.status ?? 'todo')}
					class="rounded border px-2 py-1"
					aria-invalid={errorOf('status') ? true : undefined}
					aria-describedby={errorOf('status') ? 'status-error' : undefined}
				>
					{#each taskStatuses as status (status)}
						<option value={status}>{statusLabel[status]}</option>
					{/each}
				</select>
			</label>
			{@render fieldError('status')}
		</div>
		<div class="flex flex-col gap-1">
			<label class="flex flex-col gap-1">
				優先度
				<select
					name="priority"
					value={initial('priority', task?.priority ?? 'medium')}
					class="rounded border px-2 py-1"
					aria-invalid={errorOf('priority') ? true : undefined}
					aria-describedby={errorOf('priority') ? 'priority-error' : undefined}
				>
					{#each taskPriorities as priority (priority)}
						<option value={priority}>{priorityLabel[priority]}</option>
					{/each}
				</select>
			</label>
			{@render fieldError('priority')}
		</div>
		<div class="flex flex-col gap-1">
			<label class="flex flex-col gap-1">
				期限
				<input
					type="date"
					name="dueAt"
					value={initial('dueAt', task?.dueAt ?? '')}
					class="rounded border px-2 py-1"
					aria-invalid={errorOf('dueAt') ? true : undefined}
					aria-describedby={errorOf('dueAt') ? 'dueAt-error' : undefined}
				/>
			</label>
			{@render fieldError('dueAt')}
		</div>
		<div class="flex flex-col gap-1">
			<label class="flex flex-col gap-1">
				担当者
				<select
					name="assigneeId"
					value={initial('assigneeId', task?.assignee?.id ?? '')}
					class="rounded border px-2 py-1"
					aria-invalid={errorOf('assigneeId') ? true : undefined}
					aria-describedby={errorOf('assigneeId') ? 'assigneeId-error' : undefined}
				>
					<option value="">なし</option>
					{#each members as member (member.id)}
						<option value={member.id}>{member.name}</option>
					{/each}
				</select>
			</label>
			{@render fieldError('assigneeId')}
		</div>
	</div>
	{#if failure}
		<p role="alert" class="text-red-700">{failure.message}</p>
	{/if}
	<div class="flex items-center gap-4">
		<!-- 送っている間は押せない（二重送信の防止）。JS が動く前は効かない -->
		<button
			type="submit"
			disabled={pending}
			class="rounded bg-blue-600 px-3 py-1 text-white disabled:opacity-50"
		>
			{pending ? '保存中…' : task ? '保存' : '作成'}
		</button>
		<!-- やめたら、編集なら詳細へ、作成なら一覧へ -->
		<a
			href={task
				? resolve('/projects/[projectId=id]/tasks/[taskId=id]', { projectId, taskId: task.id })
				: resolve('/projects/[projectId=id]', { projectId })}
			class="text-sm underline"
		>
			やめる
		</a>
	</div>
</form>
