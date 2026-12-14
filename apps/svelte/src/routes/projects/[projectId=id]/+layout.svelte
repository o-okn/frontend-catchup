<script lang="ts">
	import { resolve } from '$app/paths';
	import type { LayoutProps } from './$types';

	let { children, data }: LayoutProps = $props();
</script>

<div class="mx-auto max-w-2xl p-6">
	<header class="mb-6 border-b pb-4">
		<a href={resolve('/')} class="text-sm underline">プロジェクトの一覧へ</a>
		<h1 class="mt-2 text-2xl font-bold">{data.project.name}</h1>
		<p class="text-gray-600">{data.project.description}</p>
		<p class="mt-1 text-sm text-gray-600">
			メンバー: {data.project.members.map((member) => member.name).join('、')}
		</p>
	</header>
	{@render children()}
</div>
