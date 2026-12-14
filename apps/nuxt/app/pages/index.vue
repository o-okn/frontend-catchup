<script setup lang="ts">
definePageMeta({ middleware: 'auth' })

// サーバーでは、useFetch が受け取ったリクエストの Cookie を付けて自分のサーバールートを呼ぶ。
// await するので、ブラウザでの遷移はデータがそろうまで前の画面のまま（上のバーが進む）
const { data, error, refresh } = await useFetch('/api/projects')

// ミドルウェアを通った後にセッションが切れていた
if (errorStatus(error.value) === 401) {
  await navigateTo({ path: '/login', query: { redirect: useRoute().fullPath } })
}
</script>

<template>
  <main class="mx-auto max-w-2xl p-6">
    <h1 class="mb-4 text-2xl font-bold">プロジェクト</h1>
    <div v-if="error" role="alert" class="text-red-600">
      読み込めませんでした: {{ errorMessage(error) }}
      <button type="button" class="ml-2 underline" @click="refresh()">もう一度</button>
    </div>
    <ul v-else class="space-y-2">
      <li v-for="project in data?.items" :key="project.id" class="rounded border p-3">
        <NuxtLink :to="`/projects/${project.id}`" class="font-semibold underline">
          {{ project.name }}
        </NuxtLink>
        <p class="text-sm text-gray-600">{{ project.description }}</p>
      </li>
    </ul>
  </main>
</template>
