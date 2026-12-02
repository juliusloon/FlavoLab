<script setup>
// Port of the legacy `evalPanel(evalInfo, task)` from views/inquiry.js.
// AI feedback stays visible information only; it never gates task progress.
const props = defineProps({
  onAskTutorEval: { type: Function, default: null },
  evalInfo: { type: Object, default: null },
  task: { type: Object, required: true },
})
</script>

<template>
  <div v-if="evalInfo && evalInfo.state && evalInfo.mode === 'admin_override'" class="eval-panel passed"><p><strong>通行词已放行 ✓</strong></p></div>
  <div v-else-if="evalInfo && evalInfo.state === 'evaluating'" class="eval-panel evaluating" role="status"><p>AI 正在整理可选反馈；你可以继续。</p><span class="eval-badge">机器反馈</span></div>
  <div v-else-if="evalInfo && evalInfo.state === 'passed'" class="eval-panel passed"><p><strong>AI 反馈：已整理参考要点 ✓</strong></p><div v-if="(evalInfo.rubricHits || []).length" class="eval-block"><span class="eval-label">命中要点</span><ul><li v-for="(h, i) in evalInfo.rubricHits" :key="i">{{ h.span || h.id }}</li></ul></div><span class="eval-badge">机器反馈</span></div>
  <div v-else-if="evalInfo && evalInfo.state === 'failed'" class="eval-panel failed"><p><strong>AI 反馈提示可补充以下内容</strong></p><div v-if="(evalInfo.missing || []).length" class="eval-block"><span class="eval-label">可补充要点</span><ul><li v-for="(m, i) in evalInfo.missing" :key="i">{{ m.point || m.id }}</li></ul></div><div v-if="(evalInfo.guidance || []).length" class="eval-block"><span class="eval-label">AI 建议</span><ul><li v-for="(g, i) in evalInfo.guidance" :key="i">{{ g }}</li></ul></div><button type="button" class="button secondary" data-action="ask-tutor-eval" :data-task-id="task.id" @click.stop="onAskTutorEval && onAskTutorEval(task.id)">询问 AI 如何理解这些提示</button><span class="eval-badge">机器反馈</span></div>
  <div v-else-if="evalInfo && evalInfo.state === 'degraded'" class="eval-panel degraded" role="status"><p>AI 反馈{{ evalInfo.reason === 'interrupted' ? '已中断' : '暂不可用' }}；自查记录已保存，你可以继续或修改作答。</p><span class="eval-badge">机器反馈</span></div>
</template>
