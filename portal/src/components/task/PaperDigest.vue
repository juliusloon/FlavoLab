<script setup>
import { usePaperReader } from '../../composables/usePaperReader.js'
const props = defineProps({ id: { type: String, required: true }, paper: { type: Object, required: true } })
const emit = defineEmits(['open-change'])
const { expanded, status, statusError, frameUrl, toggle, loaded } = usePaperReader(() => props.id, id => emit('open-change', id))
</script>
<template>
  <details class="paper-digest" :data-paper-digest="id"><summary><strong>{{ paper.label }}</strong></summary><div class="paper-digest-body"><p class="paper-one-line">{{ paper.one_line }}</p><p class="reading-guide"><strong>阅读指引</strong>　{{ paper.reading_guide }}</p><ul class="key-points"><li v-for="(k, i) in paper.key_points" :key="i">{{ k }}</li></ul><p class="data-pointer"><a :href="`./data.html?source=${id}`">查看 {{ paper.data_pointers.length }} 条文献数据</a></p><div class="paper-digest-actions"><button type="button" class="button secondary" :data-open-paper="id" :aria-expanded="String(expanded)" @click.stop="toggle">{{ expanded ? '收起论文 PDF' : '在线阅读论文 PDF' }}</button><a class="text-button" :href="`./api/paper/${id}`" target="_blank" rel="noopener noreferrer">新标签页打开 ↗</a><button type="button" class="text-button" :data-paper-ask="id">问导师解读此篇</button></div><div class="paper-panel" :hidden="!expanded"><p class="paper-status" :class="{ error: statusError }" role="status" :hidden="expanded && !status">{{ status }}</p><iframe :title="`${paper.label} 论文 PDF`" :src="frameUrl || undefined" @load="loaded"></iframe></div><p class="paper-scope">PDF 再分发须核对出版方许可。</p></div></details>
</template>
