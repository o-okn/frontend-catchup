<script lang="ts">
	import { untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import { formText, type FormFailure } from '#lib/task-form.js';

	// コメントの投稿。送っている間は送った本文を一覧の下に薄く出す（楽観的更新）。
	// 確定したコメントは、成功の後に use:enhance が動かし直す load の結果（コメントの一覧）に入る
	let {
		userName,
		failure,
		comments
	}: {
		userName: string;
		// action が fail() で返したもの（このフォームのものだけ）
		failure?: FormFailure;
		// load が返したコメントの Promise。読み直しで新しいものに替わる
		comments: Promise<unknown>;
	} = $props();

	let sending = $state<string | null>(null);
	// 入力欄の値。最初は失敗で戻ってきた文（JS なしのサーバーの描画）。
	let body = $state(untrack(() => failure?.values?.body ?? ''));
	// 新しいコメントの失敗が届いたときだけ、送った文に戻す。別の action（ステータス）の結果で
	// failure が消えても、打っている途中の文は残す（$derived だとそこで空に戻った）
	$effect.pre(() => {
		if (failure) body = failure.values?.body ?? '';
	});
</script>

{#if sending !== null}
	<ul class="mt-2 space-y-2" aria-label="送信中のコメント">
		<li class="rounded border p-2 opacity-50">
			<p class="text-sm text-gray-600">{userName}（送信中）</p>
			<p class="whitespace-pre-wrap">{sending}</p>
		</li>
	</ul>
{/if}
<form
	method="POST"
	action="?/comment"
	class="mt-3 flex flex-col gap-2"
	use:enhance={({ formData, cancel }) => {
		if (sending !== null) return cancel();
		sending = formText(formData, 'body');
		// 送る中身（formData）はもう取ってあるので、入力はすぐに空にしてよい
		body = '';
		return async ({ update, result }) => {
			await update({ reset: false });
			if (result.type === 'success') {
				// コメントは load がストリーミングで返す（update は届くのを待たない）。
				// 新しい一覧が届くまで送信中のものを出しておく
				await comments.catch(() => {});
			}
			sending = null;
		};
	}}
>
	<label class="flex flex-col gap-1 text-sm">
		コメント
		<textarea name="body" required rows="3" bind:value={body} class="rounded border px-2 py-1"
		></textarea>
	</label>
	{#if failure && sending === null}
		<p role="alert" class="text-red-700">
			{failure.fieldErrors.body
				? `コメントを確かめてください（${failure.fieldErrors.body}）`
				: failure.message}
		</p>
	{/if}
	<button
		type="submit"
		disabled={sending !== null}
		class="self-start rounded bg-blue-600 px-3 py-1 text-white disabled:opacity-50"
	>
		{sending !== null ? '投稿中…' : '投稿'}
	</button>
</form>
