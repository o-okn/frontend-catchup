<script setup lang="ts">
// props の task は親の reactive なオブジェクトそのもの。task.done を読むのはこの部品の描画関数だけなので、
// done が変わると、親ではなくこの行だけが描き直される
defineProps<{ task: LabTask }>()
const emit = defineEmits<{ toggle: [id: number] }>()

onMounted(() => countLab('rows'))
onUpdated(() => countLab('rows'))
</script>

<template>
  <li>
    <label>
      <input type="checkbox" :checked="task.done" @change="emit('toggle', task.id)">
      {{ task.title }}
    </label>
  </li>
</template>
