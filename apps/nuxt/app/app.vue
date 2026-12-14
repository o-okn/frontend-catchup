<script setup lang="ts">
const user = useCurrentUser()

const logout = async () => {
  await $fetch('/api/logout', { method: 'POST' })
  user.value = null
  await navigateTo('/login')
}
</script>

<template>
  <div>
    <NuxtRouteAnnouncer />
    <header v-if="user" class="flex items-center justify-end gap-3 border-b px-6 py-2 text-sm">
      <span>ログイン中: {{ user.name }}</span>
      <button type="button" class="rounded border px-2 py-1" @click="logout">ログアウト</button>
    </header>
    <NuxtPage />
  </div>
</template>
