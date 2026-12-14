<script setup lang="ts">
const { data, status, error } = await useFetch('/api/projects')
</script>

<template>
  <main class="mx-auto max-w-2xl p-6">
    <h1 class="mb-4 text-2xl font-bold">プロジェクト</h1>
    <p v-if="status === 'pending'">読み込み中…</p>
    <p v-else-if="error" role="alert" class="text-red-600">
      読み込めませんでした: {{ error.statusMessage ?? error.message }}
    </p>
    <ul v-else class="space-y-2">
      <li v-for="project in data?.items" :key="project.id" class="rounded border p-3">
        <p class="font-semibold">{{ project.name }}</p>
        <p class="text-sm text-gray-600">{{ project.description }}</p>
      </li>
    </ul>
  </main>
</template>
