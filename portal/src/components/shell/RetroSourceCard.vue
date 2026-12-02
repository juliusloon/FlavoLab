<script setup>
import { computed } from 'vue'
import { validImportRecord } from '@lab/retro-import.js'

const props = defineProps({ run: { type: Object, required: true }, content: { type: Object, required: true }, onPapers: { type: Function, default: null }, onExport: { type: Function, default: null } })
const record = computed(() => validImportRecord(props.run.retroImport) ? props.run.retroImport : null)
const source = computed(() => props.content.sources.find(item => item.source_id === record.value?.packet.selection.source_id))
const back = computed(() => {
  if (!record.value) return ''
  const url = new URL(window.location.href)
  url.port = '8767'
  url.pathname = '/'
  url.search = new URLSearchParams({ run: record.value.packet.run.id }).toString()
  url.hash = ''
  return url.href
})
</script>

<template>
  <section v-if="record" class="retro-source-card" aria-label="逆合成来源"><strong>逆合成计算候选 · {{ source?.label || record.packet.selection.source_id }}</strong><p>FlavoRetro 计算候选已匹配目标结构与论文，原始运行尚未独立复算。</p><div class="actions"><a class="button secondary" :href="back" target="_blank" rel="noopener">查看原始候选</a><button class="button secondary" data-action="retro-papers" @click.stop="onPapers && onPapers()">阅读与比较三篇论文</button><button class="button secondary" data-action="retro-export" @click.stop="onExport && onExport()">导出计算来源</button></div><p class="fine-print">计算来源已随本机练习保存 · 未产生实验观测</p></section>
</template>
