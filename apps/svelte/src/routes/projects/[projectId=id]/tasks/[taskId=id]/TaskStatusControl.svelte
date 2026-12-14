<script lang="ts">
	import { taskStatuses, type TaskStatus } from 'api/client';
	import { enhance } from '$app/forms';
	import { statusLabel } from '#lib/labels.js';
	import type { FormFailure } from '#lib/task-form.js';

	// ステータスを押したらすぐに変わって見える（楽観的更新）。
	// 送った値を sending に持ち、update()（action と、その後の load の読み直し）が終わるまでそれを出す。
	// 終われば load の新しい値（status）になる。失敗したら status は古いままなので、元に戻って見える
	let {
		status,
		failure
	}: {
		status: TaskStatus;
		// action が fail() で返したもの（このフォームのものだけ）
		failure?: FormFailure;
	} = $props();

	let sending = $state<TaskStatus | null>(null);
	const shown = $derived(sending ?? status);
</script>

<form
	method="POST"
	action="?/status"
	class="flex flex-wrap items-center gap-2"
	use:enhance={({ formData, cancel }) => {
		// 送っている間は送らない。disabled は次の描画まで効かないので、ここで同期的に止める
		if (sending) return cancel();
		sending = taskStatuses.find((value) => value === formData.get('status')) ?? null;
		return async ({ update }) => {
			await update();
			sending = null;
		};
	}}
>
	<span>{statusLabel[shown]}</span>
	{#each taskStatuses as value (value)}
		<button
			type="submit"
			name="status"
			{value}
			disabled={value === shown || sending !== null}
			aria-pressed={value === shown}
			class="rounded border px-2 text-xs disabled:opacity-40"
		>
			{statusLabel[value]}にする
		</button>
	{/each}
	<!-- 送っている間は前の失敗を出さない -->
	{#if failure && !sending}
		<span role="alert" class="text-red-700">{failure.message}</span>
	{/if}
</form>
