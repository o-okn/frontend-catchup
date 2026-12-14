<script setup lang="ts">
// /projects/:projectId/tasks/:taskId/edit タスクの編集。詳細（[taskId]/index.vue）の中には入れない（並んだページ）
definePageMeta({
  validate: (route) => parseId(route.params.projectId) !== null && parseId(route.params.taskId) !== null,
})

const route = useRoute()
const projectId = computed(() => parseId(route.params.projectId) ?? 0)
const taskId = computed(() => parseId(route.params.taskId))

// 詳細のページと同じ key。開くたびに取り直すので、フォームの初期値はいつも最新
const { data: task, error, refresh } = await useFetch(() => `/api/tasks/${taskId.value}`, {
  key: () => taskKey(taskId.value),
})
const { data: project } = useNuxtData<{ members: { id: string; name: string }[] }>(projectKey(projectId.value))

if (isNotFound(error.value) || (task.value && task.value.projectId !== projectId.value)) {
  throw createError({ status: 404, statusText: 'タスクが見つかりません', fatal: true })
}
</script>

<template>
  <section>
    <h2 class="mb-3 text-xl font-bold">タスクを編集する</h2>
    <div v-if="error" role="alert" class="text-red-600">
      タスクを読み込めませんでした: {{ errorMessage(error) }}
      <button type="button" class="ml-2 underline" @click="refresh()">もう一度</button>
    </div>
    <!-- key: 別のタスクの編集に移ったら、フォームの入力を作り直す -->
    <TaskForm v-else-if="task" :key="task.id" :project-id="projectId" :members="project?.members ?? []" :task="task" />
  </section>
</template>
