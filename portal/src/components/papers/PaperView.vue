<script setup>
import { usePaperReader } from '../../composables/usePaperReader.js'

const props = defineProps({
  route: { type: Object, required: true },
  source: { type: Object, required: true },
  summary: { type: String, required: true },
})
const emit = defineEmits(['open-change'])
const { expanded, status, statusError, frameUrl, toggle, loaded } = usePaperReader(() => props.source.source_id, id => emit('open-change', id))
</script>

<template>
  <section class="paper-view" :data-paper-view="source.source_id"><div class="paper-points-wrap"><ul class="paper-points"><li><strong>方向</strong><p>{{ route.evidence.direction }}</p></li><li><strong>催化</strong><p>{{ route.evidence.catalyst }}</p></li><li><strong>供体</strong><p>{{ route.evidence.donor }}</p></li><li><strong>小结</strong><p>{{ summary }}</p></li></ul></div><div class="paper-actions"><button class="button secondary" :data-open-paper="source.source_id" :aria-expanded="String(expanded)" @click.stop="toggle">{{ expanded ? '收起论文 PDF' : '在线阅读论文 PDF' }}</button></div><div class="paper-panel" :hidden="!expanded"><p class="paper-status" :class="{ error: statusError }" role="status" :hidden="expanded && !status">{{ status }}</p><iframe :title="`${source.label} 论文 PDF`" :src="frameUrl || undefined" @load="loaded"></iframe></div></section>
</template>
