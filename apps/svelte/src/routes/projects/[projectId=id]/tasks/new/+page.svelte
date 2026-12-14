<script lang="ts">
	import TaskForm from '../TaskForm.svelte';
	import type { PageProps } from './$types';

	// form: action が fail() で返したもの（JS なしで送ったときも、ページの描き直しで入る）
	let { data, form, params }: PageProps = $props();
</script>

<section>
	<h2 class="mb-3 text-xl font-bold">タスクを作る</h2>
	<TaskForm members={data.project.members} failure={form} projectId={params.projectId} />
</section>
