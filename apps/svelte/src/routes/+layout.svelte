<script lang="ts">
	import './layout.css';
	import favicon from '#lib/assets/favicon.svg';
	import type { LayoutProps } from './$types';

	let { children, data }: LayoutProps = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

{#if data.user}
	<header class="flex items-center justify-end gap-3 border-b px-6 py-2 text-sm">
		<span>ログイン中: {data.user.name}</span>
		<!-- use:enhance を付けない普通の POST。応答の 303 でページごと読み直す -->
		<form method="POST" action="/logout">
			<button type="submit" class="rounded border px-2 py-1">ログアウト</button>
		</form>
	</header>
{/if}

{@render children()}
