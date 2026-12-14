<script setup lang="ts">
definePageMeta({ layout: false })

const route = useRoute()
const email = ref('')
const password = ref('')
const pending = ref(false)
const errorMessage = ref('')

const submit = async () => {
  pending.value = true
  errorMessage.value = ''
  try {
    // 自分のサーバールート（3004）に送る。API の Set-Cookie はサーバールートが書き写す
    await $fetch('/api/login', {
      method: 'POST',
      body: { email: email.value, password: password.value },
    })
    await navigateTo(safeRedirect(route.query.redirect))
  } catch (error) {
    errorMessage.value =
      // $fetch のエラー（FetchError）は statusCode を持つ
      (error as { statusCode?: number }).statusCode === 401
        ? 'メールアドレスかパスワードが違います'
        : 'ログインできませんでした'
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <main class="mx-auto max-w-sm p-6">
    <h1 class="mb-4 text-2xl font-bold">ログイン</h1>
    <form class="space-y-3" @submit.prevent="submit">
      <label class="block">
        メールアドレス
        <input
          v-model="email"
          name="email"
          type="email"
          autocomplete="username"
          required
          class="mt-1 block w-full rounded border px-2 py-1"
        >
      </label>
      <label class="block">
        パスワード
        <input
          v-model="password"
          name="password"
          type="password"
          autocomplete="current-password"
          required
          class="mt-1 block w-full rounded border px-2 py-1"
        >
      </label>
      <p v-if="errorMessage" role="alert" class="text-red-600">{{ errorMessage }}</p>
      <button type="submit" :disabled="pending" class="rounded bg-blue-600 px-3 py-1 text-white disabled:opacity-50">
        {{ pending ? 'ログイン中…' : 'ログイン' }}
      </button>
    </form>
  </main>
</template>
