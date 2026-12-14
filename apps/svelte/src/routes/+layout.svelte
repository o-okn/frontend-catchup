<script lang="ts">
	import { resolve } from '$app/paths';
	import './layout.css';
	import favicon from '#lib/assets/favicon.svg';
	import { navigating } from '$app/state';
	import type { LayoutProps } from './$types';

	let { children, data }: LayoutProps = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

<!-- ログイン画面（未ログイン）では出さない -->
{#if data.user}
	<header class="flex items-center justify-between gap-3 border-b px-6 py-2 text-sm">
		<a href={resolve('/')} class="font-semibold">タスク管理</a>
		<div class="flex items-center gap-3">
			<span>ログイン中: {data.user.name}</span>
			<!-- use:enhance を付けない普通の POST。応答の 303 でページごと読み直す -->
			<form method="POST" action="/logout">
				<button type="submit" class="rounded border px-2 py-1">ログアウト</button>
			</form>
		</div>
	</header>
{/if}

<!-- 遷移の間（次のページの load を待っている間）は前の画面のまま。navigating.to が null でなければ遷移中 -->
{#if navigating.to}
	<p class="fixed top-2 left-1/2 -translate-x-1/2 rounded bg-blue-600 px-2 py-1 text-sm text-white">
		読み込み中…
	</p>
{/if}
<div class={navigating.to ? 'opacity-50' : ''}>
	{@render children()}
</div>
