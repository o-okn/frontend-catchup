<script setup lang="ts">
// /projects/:projectId/tasks/new タスクの作成。親のページ（[projectId].vue）の <NuxtPage /> に入る
definePageMeta({
  // meta は親から順に上書きでまとめられ、効くのは子の validate だけ。親の projectId もここで確かめる
  validate: (route) => parseId(route.params.projectId) !== null,
})

const route = useRoute()
const projectId = computed(() => parseId(route.params.projectId) ?? 0)
// 担当者の選択肢は、親のページがもう取ってあるデータを読む（API は呼ばない）
const { data: project } = useNuxtData<{ members: { id: string; name: string }[] }>(projectKey(projectId.value))
</script>

<template>
  <section>
    <h2 class="mb-3 text-xl font-bold">タスクを作る</h2>
    <TaskForm :project-id="projectId" :members="project?.members ?? []" />
  </section>
</template>
