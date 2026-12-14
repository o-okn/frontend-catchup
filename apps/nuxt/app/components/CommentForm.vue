<script setup lang="ts">
// コメントの投稿。送っている間は送った本文を一覧の下に薄く出す（楽観的更新）。
// 確定したコメントは、コメントのデータ（commentsKey）を取り直した一覧に入る
const props = defineProps<{ taskId: number }>()

const user = useCurrentUser()
const route = useRoute()
const body = ref('')
const sending = ref<string | null>(null)
const failure = ref<FormFailure | null>(null)

const submit = async () => {
  if (sending.value !== null) return
  const text = body.value
  // 送り始めたら入力を空にし、送った本文は「送信中」として出す
  sending.value = text
  body.value = ''
  failure.value = null
  try {
    await $fetch(`/api/tasks/${props.taskId}/comments`, { method: 'POST', body: { body: text } })
    // 取り直しが終わるまで「送信中」を残す。先に消すと、一覧に入る前に一度消えて見える
    await refreshNuxtData(commentsKey(props.taskId))
  } catch (e) {
    if (fetchStatus(e) === 401) {
      await navigateTo({ path: '/login', query: { redirect: route.fullPath } })
      return
    }
    failure.value = toFailure(e, '投稿できませんでした')
    // 失敗したら、送った文を入力欄に戻す
    body.value = text
  } finally {
    sending.value = null
  }
}
</script>

<template>
  <div>
    <ul v-if="sending !== null" class="mt-2 space-y-2" aria-label="送信中のコメント">
      <li class="rounded border p-2 opacity-50">
        <p class="text-sm text-gray-600">{{ user?.name }}（送信中）</p>
        <p class="whitespace-pre-wrap">{{ sending }}</p>
      </li>
    </ul>
    <form method="post" class="mt-3 flex flex-col gap-2" @submit.prevent="submit">
      <label class="flex flex-col gap-1 text-sm">
        コメント
        <textarea v-model="body" name="body" required rows="3" class="rounded border px-2 py-1" />
      </label>
      <p v-if="failure" role="alert" class="text-red-700">
        {{ failure.fieldErrors.body ? `コメントを確かめてください（${failure.fieldErrors.body}）` : failure.message }}
      </p>
      <button
        type="submit"
        :disabled="sending !== null"
        class="self-start rounded bg-gray-900 px-3 py-1 text-white disabled:opacity-50"
      >
        {{ sending !== null ? '投稿中…' : '投稿' }}
      </button>
    </form>
  </div>
</template>
