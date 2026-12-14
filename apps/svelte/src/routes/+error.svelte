<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { refreshAll } from '$app/navigation';
</script>

<!-- ルートのレイアウト（ヘッダー）の中に描かれる。プロジェクトのレイアウトの load の失敗と、どのルートにも合わない URL はここ -->
<main class="mx-auto max-w-2xl p-6">
	{#if page.status === 404}
		<h1 class="mb-2 text-xl font-bold">見つかりません</h1>
		<!-- どのルートにも合わないときの message は SvelteKit の決まった英語（Not Found） -->
		<p role="alert" class="text-red-600">
			{page.error?.message === 'Not Found' ? 'ページが見つかりません' : page.error?.message}
		</p>
		<a href={resolve('/')} class="mt-2 inline-block underline">プロジェクトの一覧へ</a>
	{:else}
		<p role="alert" class="text-red-600">
			読み込めませんでした（{page.status}）: {page.error?.message}
			<button type="button" class="ml-2 underline" onclick={() => refreshAll()}>もう一度</button>
		</p>
	{/if}
</main>
