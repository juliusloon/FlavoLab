<script setup>
defineProps({
  entries: { type: Array, required: true },
  selectedId: { type: String, required: true },
  onEvidenceSelect: { type: Function, default: null },
})

const usageLabel = usage => {
  if (usage === 'core') return '核心'
  if (usage === 'extended') return '扩展'
  return '背景'
}
</script>

<template>
  <aside class="evidence-catalog">
    <label class="field"><span>查找图表 / 方法</span><input type="search" data-evidence-search placeholder="输入编号或关键词"></label>
    <button v-for="x in entries" :key="x.evidence_id" type="button" :data-evidence-id="x.evidence_id" @click.stop="onEvidenceSelect && onEvidenceSelect(x.evidence_id)" :aria-current="x.evidence_id === selectedId ? 'true' : null"><strong>{{ x.evidence_id }}</strong><br>{{ x.figure || x.kind }} {{ x.panel || '' }} · {{ usageLabel(x.usage) }}</button>
  </aside>
</template>
