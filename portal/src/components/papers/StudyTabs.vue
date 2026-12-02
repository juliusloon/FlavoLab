<script setup>
const emit = defineEmits(['select'])
defineProps({
  routeId: { type: String, default: null },
})
</script>

<template>
  <div class="study-tabs" role="group" aria-label="选择研究">
    <button @click.stop="emit('select', 'all')" data-compare-route="all" :class="routeId ? '' : 'active'">并排对照</button>
    <button @click.stop="emit('select', 'analysis')" data-compare-route="analysis" :class="routeId === 'analysis' ? 'active' : ''">结论与反思</button>
  </div>
</template>
