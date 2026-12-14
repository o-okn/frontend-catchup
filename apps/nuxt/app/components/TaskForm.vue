<script setup lang="ts">
import { taskPriorities, taskStatuses } from 'api/client'

// タスクの作成と編集のフォーム。送信は $fetch で自分のサーバールートへ（JS が要る）。
// task があれば編集（PATCH /api/tasks/:id）、なければ作成（POST /api/projects/:id/tasks）
const props = defineProps<{
  projectId: number
  members: { id: string; name: string }[]
  task?: {
    id: number
    title: string
    body: string
    status: string
    priority: string
    dueAt: string | null
    assignee: { id: string } | null
  }
}>()

// 入力は v-model で持つ。失敗しても値はそのまま残る（フォームを作り直さない）
const values = reactive<TaskValues>({
  title: props.task?.title ?? '',
  body: props.task?.body ?? '',
  status: props.task?.status ?? 'todo',
  priority: props.task?.priority ?? 'medium',
  dueAt: props.task?.dueAt ?? '',
  assigneeId: props.task?.assignee?.id ?? '',
})
const pending = ref(false)
const failure = ref<FormFailure | null>(null)
const route = useRoute()

const submit = async () => {
  // 二重送信の防止。ref の書き換えは同期なので、ボタンが disabled になる前の 2 回目もここで止まる
  if (pending.value) return
  pending.value = true
  failure.value = null
  try {
    let taskId: number
    if (props.task) {
      await $fetch(`/api/tasks/${props.task.id}`, { method: 'PATCH', body: values })
      taskId = props.task.id
      // 編集のページは詳細のページと同じ key（taskKey）のデータを使っている。そのデータが「取得済み」のまま
      // 詳細に移ると、詳細の useFetch は取り直さず、直す前の値を出す。移る前に取り直しておく
      await refreshNuxtData(taskKey(taskId))
    } else {
      const created = await $fetch(`/api/projects/${props.projectId}/tasks`, { method: 'POST', body: values })
      // サーバールートは失敗を 4xx の本文（FormFailure）で返し、$fetch はそれを例外にする。ここは型を絞るだけ
      if (!created.ok) throw { data: created }
      taskId = created.id
    }
    // 作成の後の詳細・一覧は、開いたときに useFetch が取る（いま画面にないデータは持っていない）ので、古い値は出ない。
    // 移り終わるまで「保存中…」のまま（このコンポーネントは遷移で消える）
    await navigateTo(`/projects/${props.projectId}/tasks/${taskId}`)
  } catch (error) {
    pending.value = false
    if (fetchStatus(error) === 401) {
      await navigateTo({ path: '/login', query: { redirect: route.fullPath } })
      return
    }
    failure.value = toFailure(error, '保存できませんでした')
  }
}

const fieldError = (name: TaskField) => failure.value?.fieldErrors[name]
const invalid = (name: TaskField) =>
  fieldError(name) ? { 'aria-invalid': true, 'aria-describedby': `${name}-error` } : {}
</script>

<template>
  <!-- method="post": JS が動く前に押されても、入力が URL に載らないように -->
  <form method="post" class="flex flex-col gap-3" @submit.prevent="submit">
    <div class="flex flex-col gap-1">
      <label class="flex flex-col gap-1">
        タイトル
        <input v-model="values.title" name="title" required class="rounded border px-2 py-1" v-bind="invalid('title')">
      </label>
      <span v-if="fieldError('title')" id="title-error" class="text-sm text-red-700">{{ fieldError('title') }}</span>
    </div>
    <div class="flex flex-col gap-1">
      <label class="flex flex-col gap-1">
        本文
        <textarea v-model="values.body" name="body" rows="4" class="rounded border px-2 py-1" v-bind="invalid('body')" />
      </label>
      <span v-if="fieldError('body')" id="body-error" class="text-sm text-red-700">{{ fieldError('body') }}</span>
    </div>
    <div class="flex flex-wrap gap-3">
      <div class="flex flex-col gap-1">
        <label class="flex flex-col gap-1">
          ステータス
          <select v-model="values.status" name="status" class="rounded border px-2 py-1" v-bind="invalid('status')">
            <option v-for="status in taskStatuses" :key="status" :value="status">{{ statusLabel[status] }}</option>
          </select>
        </label>
        <span v-if="fieldError('status')" id="status-error" class="text-sm text-red-700">{{ fieldError('status') }}</span>
      </div>
      <div class="flex flex-col gap-1">
        <label class="flex flex-col gap-1">
          優先度
          <select v-model="values.priority" name="priority" class="rounded border px-2 py-1" v-bind="invalid('priority')">
            <option v-for="priority in taskPriorities" :key="priority" :value="priority">
              {{ priorityLabel[priority] }}
            </option>
          </select>
        </label>
        <span v-if="fieldError('priority')" id="priority-error" class="text-sm text-red-700">{{ fieldError('priority') }}</span>
      </div>
      <div class="flex flex-col gap-1">
        <label class="flex flex-col gap-1">
          期限
          <input v-model="values.dueAt" type="date" name="dueAt" class="rounded border px-2 py-1" v-bind="invalid('dueAt')">
        </label>
        <span v-if="fieldError('dueAt')" id="dueAt-error" class="text-sm text-red-700">{{ fieldError('dueAt') }}</span>
      </div>
      <div class="flex flex-col gap-1">
        <label class="flex flex-col gap-1">
          担当者
          <select v-model="values.assigneeId" name="assigneeId" class="rounded border px-2 py-1" v-bind="invalid('assigneeId')">
            <option value="">なし</option>
            <option v-for="member in members" :key="member.id" :value="member.id">{{ member.name }}</option>
          </select>
        </label>
        <span v-if="fieldError('assigneeId')" id="assigneeId-error" class="text-sm text-red-700">
          {{ fieldError('assigneeId') }}
        </span>
      </div>
    </div>
    <p v-if="failure" role="alert" class="text-red-700">{{ failure.message }}</p>
    <div class="flex items-center gap-4">
      <!-- 送っている間は押せない（二重送信の防止）。JS が動く前は効かない -->
      <button type="submit" :disabled="pending" class="rounded bg-gray-900 px-3 py-1 text-white disabled:opacity-50">
        {{ pending ? '保存中…' : task ? '保存' : '作成' }}
      </button>
      <NuxtLink :to="task ? `/projects/${projectId}/tasks/${task.id}` : `/projects/${projectId}`" class="text-sm underline">
        やめる
      </NuxtLink>
    </div>
  </form>
</template>
