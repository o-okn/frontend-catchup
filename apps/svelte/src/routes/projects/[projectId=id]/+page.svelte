<script lang="ts">
	import { resolve } from '$app/paths';
	import { statusLabel } from '#lib/labels.js';
	import type { PageProps } from './$types';

	let { data, params }: PageProps = $props();
</script>

{#if data.tasks.items.length === 0}
	<p>タスクはまだありません</p>
{:else}
	<section>
		<h2 class="mb-2 font-semibold">タスク（{data.tasks.total} 件）</h2>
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
					<span class="shrink-0 text-sm text-gray-600">{statusLabel[task.status]}</span>
				</li>
			{/each}
		</ul>
		{#if data.tasks.total > data.tasks.items.length}
			<p class="mt-2 text-sm text-gray-600">
				先頭の {data.tasks.items.length} 件を表示しています
			</p>
		{/if}
	</section>
{/if}
