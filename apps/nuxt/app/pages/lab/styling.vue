<script setup lang="ts">
// API を呼ばない実験のページ。middleware: 'auth' を付けないので、ログインは要らない。
// このページだけ、Tailwind ではなく Vue の SFC の <style>（scoped・:deep()・v-bind()）で書く（docs/14-styling.md）
const accents = { orange: '#b45309', purple: '#7c3aed' } as const

const selected = ref(1)
const accent = ref<string>(accents.orange)
const accentName = computed(() => (accent.value === accents.orange ? '橙' : '紫'))
const toggleAccent = () => {
  accent.value = accent.value === accents.orange ? accents.purple : accents.orange
}

const cards = [1, 2, 3].map(id => ({ id, label: `カード ${id}` }))
</script>

<template>
  <main
    class="page"
    data-testid="lab-styling"
  >
    <h1
      class="title"
      data-testid="page-title"
    >
      スタイリングの実験（Nuxt）
    </h1>
    <p>
      親と子の部品に同じクラス名（.title・.meta）を書いても、&lt;style scoped&gt; は互いに漏れない。カードを押すと選択が移り、枠の色は v-bind() で CSS に渡している。
    </p>
    <p
      class="meta"
      data-testid="page-meta"
    >
      親の .meta（子と同じクラス名。親はスタイルを書かない）
    </p>
    <p
      class="lab-note note"
      data-testid="global-vs-component"
    >
      グローバルの .lab-note と、この部品の .note を両方当てた段落
    </p>
    <p
      class="text-red-700 note"
      data-testid="tailwind-vs-component"
    >
      Tailwind の text-red-700 と、この部品の .note を両方当てた段落
    </p>
    <p>
      <button
        type="button"
        data-testid="accent"
        @click="toggleAccent"
      >
        強調の色を切り替える（今: {{ accentName }}）
      </button>
    </p>
    <div class="cards">
      <LabStylingCard
        v-for="card in cards"
        :id="card.id"
        :key="card.id"
        :label="card.label"
        :selected="selected === card.id"
        :accent="accent"
        @select="selected = $event"
      />
    </div>
  </main>
</template>

<!-- スコープなし: 書いたセレクタのまま、ページ全体のどの要素にも効く -->
<style>
.lab-note {
  color: #b91c1c;
  font-style: italic;
}
</style>

<!-- scoped: セレクタに [data-v-xxxx] が付き、この部品のテンプレートの要素（と子の部品のルート要素）にだけ効く -->
<style scoped>
.page {
  max-width: 48rem;
  margin: 0 auto;
  padding: 2rem;
}

.title {
  color: #1d4ed8;
  font-size: 1.5rem;
  font-weight: 700;
}

.note {
  color: #4b5563;
}

.cards {
  display: flex;
  gap: 0.5rem;
  margin-top: 1rem;
}

/* :deep() で子の部品の中の .meta まで届かせる。.cards[data-v-xxxx] .meta になる */
.cards :deep(.meta) {
  text-decoration: underline;
}
</style>
