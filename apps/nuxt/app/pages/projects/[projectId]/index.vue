<script setup lang="ts">
// /projects/:projectId のタスクの一覧。親のページ（[projectId].vue）の <NuxtPage /> に入る
const route = useRoute()
const projectId = computed(() => parseId(route.params.projectId))

const { data, error, refresh } = await useFetch(() => `/api/projects/${projectId.value}/tasks`)
</script>

<template>
  <div v-if="error" role="alert" class="text-red-600">
    タスクを読み込めませんでした: {{ errorMessage(error) }}
    <button type="button" class="ml-2 underline" @click="refresh()">もう一度</button>
  </div>
  <p v-else-if="data && data.items.length === 0">タスクはまだありません</p>
  <section v-else-if="data">
    <h2 class="mb-2 font-semibold">タスク（{{ data.total }} 件）</h2>
    <ul class="divide-y rounded border">
      <li v-for="task in data.items" :key="task.id" class="flex justify-between gap-4 p-3">
        <NuxtLink :to="`/projects/${projectId}/tasks/${task.id}`" class="underline">
          {{ task.title }}
        </NuxtLink>
        <span class="shrink-0 text-sm text-gray-600">{{ statusLabel[task.status] }}</span>
      </li>
    </ul>
    <p v-if="data.total > data.items.length" class="mt-2 text-sm text-gray-600">
      先頭の {{ data.items.length }} 件を表示しています
    </p>
  </section>
</template>
