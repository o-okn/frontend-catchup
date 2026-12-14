<script lang="ts">
	import TaskForm from '../../TaskForm.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<section>
	<h2 class="mb-3 text-xl font-bold">タスクを編集する</h2>
	<TaskForm
		members={data.project.members}
		task={data.task}
		failure={form}
		projectId={data.task.projectId}
	/>
</section>
