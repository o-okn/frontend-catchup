<script setup lang="ts">
// /projects/:projectId/tasks/:taskId のタスクの詳細とコメント
definePageMeta({
  // meta は親から順に上書きでまとめられ、効くのは子の validate だけ。親の projectId もここで確かめる
  validate: (route) => parseId(route.params.projectId) !== null && parseId(route.params.taskId) !== null,
})

const route = useRoute()
const projectId = computed(() => parseId(route.params.projectId))
const taskId = computed(() => parseId(route.params.taskId))

// 本文は await（そろうまで遷移しない）。コメントは lazy（遷移を止めず、ここで「読み込み中…」を出す）。
// lazy はブラウザではコンポーネントを描く直前（onBeforeMount）に取り始めるので、本文がそろってから取ることになる。
// サーバーでの最初の表示ではどちらも待つので、HTML には両方入る。
// key を決めておくと、ステータス・コメントを書いた後に refreshNuxtData(key) でそれぞれだけを取り直せる
const { data: task, error, refresh } = await useFetch(() => `/api/tasks/${taskId.value}`, {
  key: () => taskKey(taskId.value),
})
const {
  data: comments,
  status: commentsStatus,
  error: commentsError,
  refresh: refreshComments,
} = useFetch(() => `/api/tasks/${taskId.value}/comments`, { lazy: true, key: () => commentsKey(taskId.value) })

// ないタスク・別のプロジェクトのタスクは 404（API のタスクの詳細はプロジェクトを見ないので、ここで比べる）
if (isNotFound(error.value) || (task.value && task.value.projectId !== projectId.value)) {
  throw createError({ status: 404, statusText: 'タスクが見つかりません', fatal: true })
}
</script>

<template>
  <div>
    <div v-if="error" role="alert" class="text-red-600">
      タスクを読み込めませんでした: {{ errorMessage(error) }}
      <button type="button" class="ml-2 underline" @click="refresh()">もう一度</button>
    </div>
    <template v-else-if="task">
      <article>
        <div class="flex gap-4 text-sm">
          <NuxtLink :to="`/projects/${task.projectId}`" class="underline">タスクの一覧へ</NuxtLink>
          <NuxtLink :to="`/projects/${task.projectId}/tasks/${task.id}/edit`" class="underline">編集</NuxtLink>
        </div>
        <h2 class="mt-2 text-xl font-bold">{{ task.title }}</h2>
        <dl class="mt-2 grid grid-cols-[auto_1fr] gap-x-4 text-sm">
          <dt>ステータス</dt>
          <dd><TaskStatusControl :task-id="task.id" :status="task.status" /></dd>
          <dt>優先度</dt>
          <dd>{{ priorityLabel[task.priority] }}</dd>
          <dt>担当</dt>
          <dd>{{ task.assignee?.name ?? 'なし' }}</dd>
          <dt>期限</dt>
          <dd>{{ task.dueAt ?? 'なし' }}</dd>
          <dt>タグ</dt>
          <dd>{{ task.tags.map((tag) => tag.name).join('、') || 'なし' }}</dd>
        </dl>
        <p v-if="task.body" class="mt-4 whitespace-pre-wrap">{{ task.body }}</p>
      </article>
      <section class="mt-6">
        <!-- 投稿の後の取り直しの間は前の一覧を出したまま（data があるとき）にする -->
        <p v-if="!comments && commentsStatus === 'pending'">コメントを読み込み中…</p>
        <div v-else-if="commentsError" role="alert" class="text-red-600">
          コメントを読み込めませんでした: {{ errorMessage(commentsError) }}
          <button type="button" class="ml-2 underline" @click="refreshComments()">もう一度</button>
        </div>
        <template v-else-if="comments">
          <h3 class="mb-2 font-semibold">コメント（{{ comments.items.length }} 件）</h3>
          <p v-if="comments.items.length === 0" class="text-sm text-gray-600">コメントはまだありません</p>
          <ul v-else class="space-y-2">
            <li v-for="comment in comments.items" :key="comment.id" class="rounded border p-2">
              <p class="text-sm text-gray-600">{{ comment.author.name }}</p>
              <p class="whitespace-pre-wrap">{{ comment.body }}</p>
            </li>
          </ul>
          <CommentForm :task-id="task.id" />
        </template>
      </section>
    </template>
  </div>
</template>
