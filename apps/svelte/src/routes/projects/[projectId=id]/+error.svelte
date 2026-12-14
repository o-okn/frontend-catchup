<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { refreshAll } from '$app/navigation';
</script>

<!-- この下のページ（タスクの一覧・詳細）の load の失敗。同じフォルダの +layout.svelte（ヘッダー）の中に描かれる。
     そのレイアウト自身の load の失敗は、一つ上（routes/+error.svelte）が受ける -->
{#if page.status === 404}
	<h2 class="mb-2 text-xl font-bold">見つかりません</h2>
	<p role="alert" class="text-red-600">{page.error?.message}</p>
	<a
		href={resolve('/projects/[projectId=id]', { projectId: Number(page.params.projectId) })}
		class="mt-2 inline-block underline"
	>
		タスクの一覧へ
	</a>
{:else}
	<p role="alert" class="text-red-600">
		読み込めませんでした（{page.status}）: {page.error?.message}
		<button type="button" class="ml-2 underline" onclick={() => refreshAll()}>もう一度</button>
	</p>
{/if}
