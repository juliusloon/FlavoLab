<script setup>
import { computed } from 'vue'
import { scoreRun } from '@lab/scoring.js'
import { STAGES, canVisit } from '@lab/lab-state.js'
import { questProgress } from '@lab/quest-state.js'
import { icon, STAGE_ICONS } from '@lab/ui.js'
import { dock } from '../../stores/dock.js'

const NOTEBOOK_STAGES = ['预习与路线', '体系配制', '设备设置', '操作与取样', '文献数据分析', '最终实验报告']

const summary = computed(() => {
  dock.revision // 读取以建立响应式依赖（引擎更新时递增 revision）
  const run = dock.run
  if (!run) return null
  const s = scoreRun(run)
  if (['notebook-100-v1', 'three-paper-pending-v1'].includes(s.version)) return null
  return s
})
const stages = computed(() => {
  dock.revision // 读取以建立响应式依赖（引擎更新时递增 revision）
  const run = dock.run
  if (!run) return []
  const names = run.scoringVersion === 'notebook-100-v1' ? NOTEBOOK_STAGES : STAGES
  return names.map((name, i) => {
    let disabled = !dock.developerMode && !canVisit(run, i)
    if (!disabled && !dock.developerMode && run.scoringVersion !== 'notebook-100-v1' && i > run.stage && dock.content) {
      disabled = Array.from({ length: i }, (_, k) => k).some(k => !questProgress(run, dock.content, k).allComplete)
    }
    return { name, i, disabled, selected: run.stage === i, iconHtml: icon(STAGE_ICONS[i]) }
  })
})
</script>

<template>
  <aside class="workflow" aria-label="实验历程" id="workflow">
    <section v-if="summary" class="score-summary" aria-label="实验评分"><div><strong>已得 {{ summary.earned }} <small>/ 100 分</small></strong><span v-if="summary.pending">待评分 {{ summary.pending }} 分</span></div><a href="#/records">评分明细与规则 ↗</a></section>
    <div class="workflow-heading"><h2>实验历程</h2></div>
    <nav class="sidebar-content" id="workflow-content" aria-label="实验阶段">
      <button v-for="stage in stages" :key="stage.i" class="stage" :class="{ selected: stage.selected }" :data-stage="stage.i" :disabled="stage.disabled" :aria-current="stage.selected ? 'step' : null"><span class="stage-icon" v-html="stage.iconHtml"></span><span>{{ stage.name }}</span></button>
    </nav>
  </aside>
</template>
