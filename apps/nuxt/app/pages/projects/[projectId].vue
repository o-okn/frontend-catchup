<script setup lang="ts">
// プロジェクトの画面の共通部分（名前・説明・メンバー）。子のページ（タスクの一覧・詳細）は <NuxtPage /> に入る。
// 子の間を行き来しても、このページの key（/projects/1）は変わらないので描き直さず、useFetch も呼び直さない
definePageMeta({
  // 子のページにも効く（ルートミドルウェアは to.matched の全部から集められる）
  middleware: 'auth',
  // 数でなければ API を呼ばずに 404（error.vue）
  validate: (route) => parseId(route.params.projectId) !== null,
})

const route = useRoute()
const projectId = computed(() => parseId(route.params.projectId))

// key を決めておくと、子のページ（タスクの一覧の担当者の選択肢）が useNuxtData で同じデータを読める
const { data: project, error, refresh } = await useFetch(() => `/api/projects/${projectId.value}`, {
  key: () => projectKey(projectId.value),
})

if (errorStatus(error.value) === 401) {
  await navigateTo({ path: '/login', query: { redirect: route.fullPath } })
}
// ないプロジェクト・メンバーでないプロジェクトは、画面全体を 404 にする（SSR のステータスも 404）
if (isNotFound(error.value)) {
  throw createError({ status: 404, statusText: 'プロジェクトが見つかりません', fatal: true })
}
</script>

<template>
  <div class="mx-auto max-w-2xl p-6">
    <div v-if="error" role="alert" class="text-red-600">
      プロジェクトを読み込めませんでした: {{ errorMessage(error) }}
      <button type="button" class="ml-2 underline" @click="refresh()">もう一度</button>
    </div>
    <template v-else-if="project">
      <header class="mb-6 border-b pb-4">
        <NuxtLink to="/" class="text-sm underline">プロジェクトの一覧へ</NuxtLink>
        <h1 class="mt-2 text-2xl font-bold">{{ project.name }}</h1>
        <p class="text-gray-600">{{ project.description }}</p>
        <p class="mt-1 text-sm text-gray-600">
          メンバー: {{ project.members.map((member) => member.name).join('、') }}
        </p>
      </header>
      <NuxtPage />
    </template>
  </div>
</template>
