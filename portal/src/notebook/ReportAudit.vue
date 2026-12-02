<script setup>
import { computed } from 'vue'
const props = defineProps({ session: { type: Object, default: null }, kind: { type: String, required: true }, source: { type: Object, required: true } })
const entry = computed(() => props.session?.notebook?.reading?.[props.kind])
const current = computed(() => entry.value?.review)
const valid = computed(() => !!current.value && current.value.sourceId === props.source.source_id && current.value.sourceSha256 === props.source.source_sha256 && entry.value.draft.includes(current.value.evidence) && (current.value.steps || []).every(step => entry.value.draft.includes(step)))
const history = computed(() => (entry.value?.reviewHistory || []).length)
</script>
<template><p v-if="!valid && history" class="report-source-note">可选 AI 摘录核对：当前摘录与已保存核对记录不同；另有 {{ history }} 条历史记录已保留。请对照原文自行判断。</p><details v-else-if="valid" class="report-source-note"><summary>可选 AI 摘录核对记录 · PDF 第 {{ current.pages.join('、') }} 页</summary><p>来源：{{ current.sourceId }} · SHA-256 {{ current.sourceSha256 }}。AI 整理内容仅供参考，请对照 PDF 原文；此处不是本次实验观测。</p><blockquote>{{ current.evidence }}</blockquote><ol v-if="current.steps?.length"><li v-for="(step, i) in current.steps" :key="i">{{ step }}</li></ol><p v-if="history">{{ history }} 条较早记录保存在存档中。</p></details></template>
