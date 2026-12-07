<script setup>
import { ref } from 'vue'
import { PAPER_TASKS, PAPER_LOCATIONS } from './taskData.js'
import { reviewMatchesDraft } from '../reviewMatch.js'
const props = defineProps({ id: { type: String, required: true }, routeId: { type: String, required: true }, run: { type: Object, required: true }, source: { type: Object, required: true }, saveExcerpt: { type: Function, required: true }, onPaperHint: { type: Function, default: null }, onPaperReview: { type: Function, default: null } })
const item = PAPER_TASKS[props.id]
const entry = props.run.notebook.reading[props.id]
const ready = props.id !== 'results' || props.run.operation === 'sampled'
const matchingReview = entry.review && reviewMatchesDraft(entry.review, entry.draft)
let initialStatus
if (matchingReview) {
  initialStatus = `可选 AI 摘录核对记录已保存 · PDF 第 ${entry.review.pages.join('、')} 页；请回到原文自行对照。`
} else if (entry.review) {
  initialStatus = '已有 AI 摘录记录；请按当前摘录自行核对。'
} else if (entry.reviewHistory?.length) {
  initialStatus = `${entry.reviewHistory.length} 条较早的 AI 摘录核对记录保存在历史中；当前流程不受影响。`
} else {
  initialStatus = '摘录核对为可选工具，可跳过继续。'
}
const status = ref(initialStatus)
function updateExcerpt(event) {
  const message = props.saveExcerpt(props.id, event.target.value)
  if (message) status.value = message
}

</script>
<template>
  <section class="paper-task"><div class="paper-task-head"><h4>{{ item.title }}</h4><span>{{ !ready ? '待取样' : entry.draft ? '已记录摘录' : '可选' }}</span></div><p>{{ item.hint }}</p><p class="paper-task-locator">阅读定位：{{ PAPER_LOCATIONS[routeId]?.[id] || source.source_locator }}</p><template v-if="ready"><label class="field"><span>可选：记录本篇 PDF 原文摘录</span><textarea :data-paper-excerpt="id" rows="4" maxlength="4000" placeholder="从左侧 PDF 复制一段连续原文（可跳过）" :value="entry.draft" @input.stop="updateExcerpt"></textarea></label><div class="actions"><button class="button secondary" :data-paper-review="id" @click.stop="onPaperReview && onPaperReview(id, $event.target)">可选：AI 核对这段摘录</button><button class="text-button" :data-paper-hint="id" @click.stop="onPaperHint && onPaperHint(id)">问 AI 如何查找</button></div><p class="paper-review-status" role="status" :data-paper-review-status="id">{{ status }}</p><details v-if="id === 'scheme' && matchingReview && entry.review.steps?.length"><summary>查看 AI 提取的原文片段</summary><ol><li v-for="(step, index) in entry.review.steps" :key="index">{{ step }}</li></ol></details></template><p v-else class="paper-task-locked">完成本篇器材操作并取样后，可继续整理结果。</p></section>
</template>
