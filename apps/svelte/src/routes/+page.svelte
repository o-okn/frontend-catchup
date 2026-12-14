<script lang="ts">
	import { resolve } from '$app/paths';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<main class="mx-auto max-w-2xl p-6">
	<h1 class="mb-4 text-2xl font-bold">プロジェクト</h1>
	<ul class="space-y-2">
		{#each data.projects as project (project.id)}
			<li class="rounded border p-3">
				<a
					href={resolve('/projects/[projectId=id]', { projectId: project.id })}
					class="font-semibold underline"
				>
					{project.name}
				</a>
				<p class="text-sm text-gray-600">{project.description}</p>
			</li>
		{/each}
	</ul>
</main>
