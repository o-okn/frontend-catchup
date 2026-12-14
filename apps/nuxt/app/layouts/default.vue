<script setup lang="ts">
// ログイン後の全画面で共通の枠（app/layouts/default.vue）。ログイン画面は layout: false で外す
const user = useCurrentUser()

const logout = async () => {
  await $fetch('/api/logout', { method: 'POST' })
  user.value = null
  await navigateTo('/login')
}
</script>

<template>
  <div>
    <header class="flex items-center justify-between gap-3 border-b px-6 py-2 text-sm">
      <NuxtLink to="/" class="font-semibold">タスク管理</NuxtLink>
      <div v-if="user" class="flex items-center gap-3">
        <span>ログイン中: {{ user.name }}</span>
        <button type="button" class="rounded border px-2 py-1" @click="logout">ログアウト</button>
      </div>
    </header>
    <slot />
  </div>
</template>
