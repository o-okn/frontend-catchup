<script setup lang="ts">
// /projects/:projectId のタスクの一覧。親のページ（[projectId].vue）の <NuxtPage /> に入る。
// 絞り込み・並べ替え・ページは URL の検索パラメータ（?status=doing&page=2）に持つ
const route = useRoute()
const projectId = computed(() => parseId(route.params.projectId))
// 知らない値は捨てて既定に戻す
const query = computed(() => parseTaskQuery(route.query))

// query が変わると useFetch が取り直す（key にも query が入るので、条件ごとに別のデータになる）。
// 取り直している間は前の条件の data が残り、status が 'pending' になる。前のリクエストは取り消す（dedupe: 'cancel'）
const { data, error, refresh, status } = await useFetch(
  () => `/api/projects/${projectId.value}/tasks`,
  { query: () => toSearchQuery(query.value) },
)

// 担当者の選択肢（メンバー）は、親のページがもう取ってあるデータを読む（API は呼ばない）
const { data: project } = useNuxtData<{ members: { id: string; name: string }[] }>(
  projectKey(projectId.value),
)

const filtered = computed(
  () => query.value.status !== undefined || query.value.assigneeId !== undefined || query.value.q !== undefined,
)
// ページ送りのリンク。絞り込みと並べ替えはそのままにページだけを変える
const pageTo = (n: number) => ({
  path: route.path,
  query: toSearchQuery({ ...query.value, page: n > 1 ? n : undefined }),
})
</script>

<template>
  <div>
    <TaskFilters :members="project?.members ?? []" :query="query" />
    <div v-if="error" role="alert" class="text-red-600">
      タスクを読み込めませんでした: {{ errorMessage(error) }}
      <button type="button" class="ml-2 underline" @click="refresh()">もう一度</button>
    </div>
    <section v-else-if="data" :aria-busy="status === 'pending'" :class="{ 'opacity-50': status === 'pending' }">
      <div class="mb-2 flex items-center justify-between">
        <h2 class="font-semibold">タスク（{{ data.total }} 件）</h2>
        <NuxtLink :to="`/projects/${projectId}/tasks/new`" class="text-sm underline">タスクを作る</NuxtLink>
      </div>
      <p v-if="data.items.length === 0">
        {{
          data.total > 0
            ? 'このページにはタスクがありません'
            : filtered
              ? '条件に合うタスクはありません'
              : 'タスクはまだありません'
        }}
      </p>
      <ul v-else class="divide-y rounded border">
        <li v-for="task in data.items" :key="task.id" class="flex justify-between gap-4 p-3">
          <NuxtLink :to="`/projects/${projectId}/tasks/${task.id}`" class="underline">
            {{ task.title }}
          </NuxtLink>
          <span class="shrink-0 text-sm text-gray-600">
            {{ statusLabel[task.status] }}・{{ priorityLabel[task.priority]
            }}<template v-if="task.dueAt">・{{ task.dueAt }}</template><template v-if="task.assignee">・{{ task.assignee.name }}</template>
          </span>
        </li>
      </ul>
      <nav v-if="data.totalPages > 1" aria-label="ページ送り" class="mt-3 flex items-center gap-4 text-sm">
        <NuxtLink v-if="data.page > 1" :to="pageTo(data.page - 1)" class="underline">前へ</NuxtLink>
        <span v-else class="text-gray-400">前へ</span>
        <span>{{ data.page }} / {{ data.totalPages }} ページ</span>
        <NuxtLink v-if="data.page < data.totalPages" :to="pageTo(data.page + 1)" class="underline">次へ</NuxtLink>
        <span v-else class="text-gray-400">次へ</span>
      </nav>
    </section>
  </div>
</template>
