<script setup>
import { computed } from 'vue'
import { introProgress } from '@lab/lab-state.js'
import { questProgress, canOpenTask, taskPassed } from '@lab/quest-state.js'
import { icon } from '@lab/ui.js'
import { dock } from '../../stores/dock.js'
import { shortTitles, taskSummaries, stageHints } from '../../services/questData.js'

const notebookMode = computed(() => {
  dock.revision // 读取以建立响应式依赖（引擎更新时递增 revision）
  return dock.run?.scoringVersion === 'notebook-100-v1'
})
const progress = computed(() => {
  dock.revision // 读取以建立响应式依赖（引擎更新时递增 revision）
  if (!dock.run || !dock.content || notebookMode.value) return null
  return questProgress(dock.run, dock.content)
})
const introComplete = computed(() => {
  dock.revision // 读取以建立响应式依赖（引擎更新时递增 revision）
  return dock.run ? introProgress(dock.run).complete : false
})
const tasks = computed(() => {
  dock.revision // 读取以建立响应式依赖（引擎更新时递增 revision）
  const run = dock.run
  const content = dock.content
  if (!run || !content || notebookMode.value) return []
  const p = questProgress(run, content)
  const activeTask = content.learning.steps.find(t => t.id === dock.activeTask)
  const activeId = activeTask && !taskPassed(run, activeTask) ? dock.activeTask : null
  return p.tasks.map(t => {
    const passed = taskPassed(run, t)
    const active = t.id === (activeId || p.currentId)
    const summary = (run.stage >= 1 && run.stage <= 3 ? stageHints[t.id] : null) || taskSummaries[t.id] || t.goal_requirement
    return { id: t.id, title: shortTitles[t.id] || t.title, summary, passed, active, enabled: introComplete.value && canOpenTask(run, content, t.id) }
  })
})
const toggleLabel = '主线任务'
</script>

<template>
  <aside class="quest-panel" id="quest-panel" aria-label="主线任务">
    <template v-if="notebookMode">
      <div class="quest-heading"><h2>实验笔记本</h2><button type="button" class="sidebar-toggle" data-toggle-sidebar="quests" aria-expanded="true" aria-controls="quest-panel-content workflow-content" :aria-label="`收起${toggleLabel}`" :title="`收起${toggleLabel}`"><span class="sidebar-toggle-arrow" v-html="icon('down')"></span><span class="sidebar-rail-icon" v-html="icon('steps')"></span></button></div>
      <div class="sidebar-content" id="quest-panel-content"><p>预习、演练、文献分析与终稿，共用这一份记录。</p><a class="button secondary" href="#/notebook">打开实验笔记本</a></div>
    </template>
    <template v-else-if="progress">
      <div class="quest-heading"><h2>主线任务</h2><span class="sidebar-count">{{ progress.completed }}<small> / {{ progress.total }}</small></span><button type="button" class="sidebar-toggle" data-toggle-sidebar="quests" aria-expanded="true" aria-controls="quest-panel-content workflow-content" :aria-label="`收起${toggleLabel}`" :title="`收起${toggleLabel}`"><span class="sidebar-toggle-arrow" v-html="icon('down')"></span><span class="sidebar-rail-icon" v-html="icon('steps')"></span></button></div>
      <div class="sidebar-content" id="quest-panel-content"><progress class="quest-progress" aria-label="本阶段自查进度" :max="progress.total || 1" :value="progress.completed"></progress><div class="quest-list">
        <button v-for="t in tasks" :key="t.id" class="quest-row" :class="{ current: t.active, done: t.passed }" :data-task="t.id" :disabled="!t.enabled" :aria-current="t.active ? 'step' : null"><span class="quest-number">{{ t.passed ? '✓' : t.id }}<span v-if="t.passed" class="sr-only"> 已完成</span></span><span class="quest-copy"><strong>{{ t.title }}</strong><small>{{ t.summary }}</small></span><span v-if="t.active" v-html="icon('arrow')"></span></button>
      </div></div>
    </template>
  </aside>
</template>
