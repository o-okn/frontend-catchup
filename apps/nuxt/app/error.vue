<script setup lang="ts">
import type { NuxtError } from '#app'

// ページの外で起きたエラー（createError({ fatal: true })・validate の false・どのページにも合わない URL）の画面。
// レイアウトの外に出るので、ヘッダーも含めて画面全体がこれに替わる
const props = defineProps<{ error: NuxtError }>()

const status = computed(() => props.error.status ?? props.error.statusCode ?? 500)
const notFound = computed(() => status.value === 404)
</script>

<template>
  <main class="mx-auto max-w-2xl p-6">
    <h1 class="mb-4 text-2xl font-bold">{{ notFound ? '見つかりません' : 'エラーが起きました' }}</h1>
    <p role="alert" class="text-red-600">
      {{ notFound ? 'ページかデータが見つかりません。' : `読み込めませんでした（${status}）` }}
    </p>
    <button type="button" class="mt-4 underline" @click="clearError({ redirect: '/' })">
      プロジェクトの一覧へ
    </button>
  </main>
</template>
