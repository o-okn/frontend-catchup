<script setup lang="ts">
// API を呼ばない実験のページ。middleware: 'auth' を付けないので、ログインは要らない。
// setup はこの部品につき 1 回だけ動く。描き直すのは、テンプレートから作られた描画関数のほう
const tasks = ref(initialLabTasks())
const counter = ref(0)

// ref の中の配列とオブジェクトは Proxy になる。task.done への代入を Proxy が拾い、それを読んだ所にだけ知らせる
const toggle = (id: number) => {
  const task = tasks.value.find(t => t.id === id)
  if (task) task.done = !task.done
}

// 読んだ値（各 task.done）が変わったときだけ計算し直す。counter が変わっても計算しない
const completed = computed(() => {
  countLab('derived')
  return tasks.value.filter(task => task.done).length
})

// flush: 'post'（DOM の更新の後）。サーバーでは動かない（watchEffect はサーバーでも 1 回動き、document がない）
watchPostEffect(() => {
  countLab('effect')
  document.title = `完了 ${completed.value} 件 | リアクティビティ`
})

onMounted(() => {
  countLab('page')
  reportLab('最初の描画')
})
onUpdated(() => countLab('page'))

const onRowToggle = (id: number) => runLab(`タスク ${id} の切り替え`, () => toggle(id))
</script>

<template>
  <main class="mx-auto w-full max-w-3xl p-8">
    <h1 class="mb-2 text-2xl font-bold">
      リアクティビティの実験（Nuxt）
    </h1>
    <p class="mb-2 text-sm text-gray-600">
      1 件を切り替えたとき、何が何回動いたかを数える。数は直前の操作のもの。page: ページの描画（最初の描画と onUpdated）、rows: 行の LabTaskRow の描画（同じ）、derived: 完了数の computed、effect: タイトルを書き換える watchPostEffect。
    </p>
    <p data-testid="completed">
      完了 {{ completed }} / {{ tasks.length }}
    </p>
    <p class="flex gap-2">
      <button
        id="toggle"
        type="button"
        class="rounded border px-2 py-1"
        @click="runLab('タスク 1 の切り替え', () => toggle(1))"
      >
        タスク 1 を切り替える
      </button>
      <button
        id="increment"
        type="button"
        class="rounded border px-2 py-1"
        @click="runLab('関係ないカウンター', () => counter++)"
      >
        関係ないカウンター: {{ counter }}
      </button>
    </p>
    <pre
      id="lab-counts"
      aria-live="polite"
      class="my-2 bg-gray-100 p-2"
    />
    <ul class="columns-4 text-sm">
      <LabTaskRow
        v-for="task in tasks"
        :key="task.id"
        :task="task"
        @toggle="onRowToggle"
      />
    </ul>
  </main>
</template>
