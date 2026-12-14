<script setup lang="ts">
import { taskSortKeys, taskStatuses } from 'api/client'

// 絞り込みのフォーム。<form method="get"> なので JS なしでも普通の GET のフォームとして送れる。
// JS が動いた後は送信を止め、router.replace で URL の検索パラメータだけを変える（ページの useFetch が取り直す）
const props = defineProps<{
  members: { id: string; name: string }[]
  query: TaskQuery
}>()

// キーワードを打ち終わってから URL を変えるまでの待ち時間
const debounceMs = 300

const route = useRoute()
const router = useRouter()
const keyword = useTemplateRef('keyword')

// フォームの中身はこのコンポーネントの状態に持つ（v-model）。URL から直接作ると、遷移が終わって
// URL が変わるまで、選んだ値が元に戻って見えるため
const toFields = (query: TaskQuery) => ({
  q: query.q ?? '',
  status: query.status ?? '',
  assigneeId: query.assigneeId ?? '',
  sort: query.sort ?? 'createdAt',
  order: query.order ?? 'desc',
})
const fields = reactive(toFields(props.query))

// 戻る・進むや、ページ送りのリンクで URL が変わったら、フォームの中身を URL に合わせる。
// 打っている途中のキーワードは上書きしない
watch(
  () => props.query,
  (query) => {
    const next = toFields(query)
    const typing = import.meta.client && document.activeElement === keyword.value
    Object.assign(fields, typing ? { ...next, q: fields.q } : next)
  },
)

let timer: ReturnType<typeof setTimeout> | undefined
onBeforeUnmount(() => clearTimeout(timer))

// フォームの今の値から検索パラメータを作る。空の項目と既定値は URL に出さず、1 ページ目に戻す
async function apply() {
  clearTimeout(timer)
  const next = parseTaskQuery({ ...fields })
  // replace: 文字を打つたびに履歴を増やさない。パスが同じなので一番上へのスクロールもしない（Nuxt の既定）。
  // navigateTo ではなく router.replace にする: 前の遷移のルートミドルウェア（auth）が動いている間に
  // navigateTo を呼ぶと、ミドルウェアの戻り値として扱われて遷移しない（続けて選ぶと 2 つ目が消えた）
  await router.replace({ path: route.path, query: toSearchQuery({ ...next, page: undefined }) })
}

function onKeyword() {
  clearTimeout(timer)
  timer = setTimeout(apply, debounceMs)
}
</script>

<template>
  <form
    method="get"
    role="search"
    class="mb-4 flex flex-wrap items-end gap-3 text-sm"
    @submit.prevent="apply"
  >
    <label class="flex flex-col gap-1">
      キーワード
      <input
        ref="keyword"
        v-model="fields.q"
        type="search"
        name="q"
        maxlength="100"
        class="rounded border px-2 py-1"
        @input="onKeyword"
      >
    </label>
    <label class="flex flex-col gap-1">
      ステータス
      <select v-model="fields.status" name="status" class="rounded border px-2 py-1" @change="apply">
        <option value="">すべて</option>
        <option v-for="status in taskStatuses" :key="status" :value="status">
          {{ statusLabel[status] }}
        </option>
      </select>
    </label>
    <label class="flex flex-col gap-1">
      担当者
      <select v-model="fields.assigneeId" name="assigneeId" class="rounded border px-2 py-1" @change="apply">
        <option value="">すべて</option>
        <option v-for="member in members" :key="member.id" :value="member.id">
          {{ member.name }}
        </option>
      </select>
    </label>
    <label class="flex flex-col gap-1">
      並べ替え
      <select v-model="fields.sort" name="sort" class="rounded border px-2 py-1" @change="apply">
        <option v-for="key in taskSortKeys" :key="key" :value="key">{{ sortLabel[key] }}</option>
      </select>
    </label>
    <label class="flex flex-col gap-1">
      順
      <select v-model="fields.order" name="order" class="rounded border px-2 py-1" @change="apply">
        <option value="desc">降順</option>
        <option value="asc">昇順</option>
      </select>
    </label>
    <button type="submit" class="rounded border px-3 py-1">絞り込む</button>
  </form>
</template>
