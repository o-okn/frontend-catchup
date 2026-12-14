<script setup lang="ts">
import { taskStatuses, type TaskStatus } from 'api/client'

// ステータスを押したらすぐに変わって見える（楽観的更新）。
// 送っている間は送った値（sending）を出し、詳細のデータ（taskKey）を取り直し終えたら本物の値に戻す
const props = defineProps<{ taskId: number; status: TaskStatus }>()

const sending = ref<TaskStatus | null>(null)
const error = ref('')
const route = useRoute()
const shown = computed(() => sending.value ?? props.status)

const change = async (next: TaskStatus) => {
  // 送っている間は押せない（2 つの PATCH の着く順番で結果が変わらないように）
  if (sending.value) return
  sending.value = next
  error.value = ''
  try {
    await $fetch(`/api/tasks/${props.taskId}`, { method: 'PATCH', body: { status: next } })
    // 取り直しが終わるまで sending を残す。先に消すと、古い status に一度戻って見える
    await refreshNuxtData(taskKey(props.taskId))
  } catch (e) {
    if (fetchStatus(e) === 401) {
      await navigateTo({ path: '/login', query: { redirect: route.fullPath } })
      return
    }
    // 失敗したら sending を消すだけで、props.status（古い値のまま）に戻る
    error.value = toFailure(e, '保存できませんでした').message
  } finally {
    sending.value = null
  }
}
</script>

<template>
  <div class="flex flex-wrap items-center gap-2">
    <span>{{ statusLabel[shown] }}</span>
    <button
      v-for="value in taskStatuses"
      :key="value"
      type="button"
      :disabled="value === shown || sending !== null"
      :aria-pressed="value === shown"
      class="rounded border px-2 text-xs disabled:opacity-40"
      @click="change(value)"
    >
      {{ statusLabel[value] }}にする
    </button>
    <span v-if="error" role="alert" class="text-red-700">{{ error }}</span>
  </div>
</template>
