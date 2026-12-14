<script setup lang="ts">
// /lab/styling のカード。親と同じクラス名（.title・.meta）を使うが、<style scoped> なので互いに漏れない
const props = defineProps<{ id: number, label: string, selected: boolean, accent: string }>()
const emit = defineEmits<{ select: [id: number] }>()
</script>

<template>
  <button
    type="button"
    class="card"
    :class="{ selected: props.selected }"
    data-testid="card"
    :aria-pressed="props.selected"
    @click="emit('select', props.id)"
  >
    <h2
      class="title"
      data-testid="card-title"
    >
      {{ props.label }}
    </h2>
    <small
      class="meta"
      data-testid="card-meta"
    >子の .meta</small>
  </button>
</template>

<style scoped>
.card {
  border: 2px solid #d1d5db;
  background: #fff;
  padding: 0.5rem 1rem;
  text-align: left;
}

/* v-bind() は CSS のカスタムプロパティ（名前はハッシュ付き）になり、値はこの部品のルート要素の style 属性に入る */
.card.selected {
  background: #fef3c7;
  border-color: v-bind('props.accent');
}

.title {
  color: #15803d;
  font-size: 1rem;
  font-weight: 600;
}

.meta {
  font-size: 0.75rem;
  color: #6b7280;
}
</style>
