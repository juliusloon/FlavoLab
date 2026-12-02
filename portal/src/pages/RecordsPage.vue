<script setup>
import { computed } from 'vue'
import { ACTIVITY_FIELDS } from '@lab/lab-state.js'
import ScoringView from '../components/records/ScoringView.vue'
import LearningRecords from '../components/records/LearningRecords.vue'

const emit = defineEmits(['select-record'])
const props = defineProps({
  onNewExperiment: { type: Function, default: null },
  onExportJson: { type: Function, default: null },
  onExportMd: { type: Function, default: null },
  onWorkbench: { type: Function, default: null },
  state: { type: Object, required: true },
  compareId: { type: String, default: '' },
  content: { type: Object, required: true },
})

const run = computed(() => props.state.current)
const routeName = id => id ? (props.content.routes.find(r => r.id === id)?.name ?? id) : ''
const other = computed(() => props.state.records.find(r => r.id === props.compareId && r.id !== run.value.id))
const history = computed(() => props.state.records.filter(r => r.id !== run.value.id))
const dateTime = value => new Date(value).toLocaleString('zh-CN')
const activityText = plan =>
  Object.entries(ACTIVITY_FIELDS)
    .filter(([key]) => plan[key])
    .map(([key, label]) => `${label} ${plan[key]} mU/mL`)
    .join('；')
const enzymeCurrent = computed(() => activityText(run.value.plan))
const enzymeOther = computed(() => other.value ? activityText(other.value.plan) : null)
const learningCount = value => `${Object.keys(value.learning?.entries ?? {}).length} 项自述`
</script>

<template>
  <div class="fg-return-row">
    <button class="text-button" type="button" data-page-back data-fallback="#/home">← 返回上一页</button>
    <a href="./index.html#/resume">继续当前练习 <svg :class="'icon '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg></a>
  </div>
  <header class="fg-page-header"><div><h1>实验记录</h1></div></header>
  <div class="record-toolbar">
    <button class="button secondary" data-action="new" type="button" @click.stop="onNewExperiment && onNewExperiment()">开始新实验</button>
    <button class="button secondary" data-action="export-json" type="button" @click.stop="onExportJson && onExportJson()">导出 JSON</button>
    <button class="button secondary" data-action="export-md" type="button" @click.stop="onExportMd && onExportMd()">导出 Markdown</button>
    <button class="button primary" data-action="workbench" type="button" @click.stop="onWorkbench && onWorkbench()">返回当前实验 <svg :class="'icon '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg></button>
  </div>
  <ScoringView :run="run" :content="content" />
  <div class="record-status">
    <strong>{{ routeName(run.route) || '未选择路线' }}</strong>
    <span>{{ run.completed ? '练习记录已保存' : '当前实验进行中' }} · {{ run.samples.length }} 个计划样品</span>
  </div>
  <h2 class="section-title">当前方案与历史记录</h2>
  <label class="field">
    <span>选择要比较的已保存记录</span>
    <select id="compare-record" @change.stop="emit('select-record', $event.target.value)">
      <option value="">选择历史记录</option>
      <option v-for="r in history" :key="r.id" :value="r.id" :selected="r.id === compareId">{{ routeName(r.route) }} · {{ dateTime(r.savedAt) }}</option>
    </select>
  </label>
  <div class="table-scroll">
    <table class="comparison">
      <thead><tr><th>项目</th><th>当前实验</th><th>历史记录</th></tr></thead>
      <tbody>
        <tr><th>路线</th><td>{{ routeName(run.route) || '—' }}</td><td>{{ other ? (routeName(other.route) || '—') : '—' }}</td></tr>
        <tr><th>选择依据</th><td>{{ run.reason || '—' }}</td><td>{{ other?.reason || '—' }}</td></tr>
        <tr><th>温度 / pH</th><td>{{ `${run.plan.temperature || '未填'} / ${run.plan.ph || '未填'}` }}</td><td>{{ other ? `${other.plan.temperature} / ${other.plan.ph}` : '—' }}</td></tr>
        <tr><th>计划时长</th><td>{{ run.plan.duration ? `${run.plan.duration} min` : '未填' }}</td><td>{{ other ? `${other.plan.duration} min` : '—' }}</td></tr>
        <tr><th>假设</th><td>{{ run.plan.hypothesis || '—' }}</td><td>{{ other?.plan.hypothesis || '—' }}</td></tr>
        <tr><th>加酶量（学生设计）</th><td>{{ enzymeCurrent || '—' }}</td><td>{{ other ? (enzymeOther || '—') : '—' }}</td></tr>
        <tr><th>学生结论</th><td>{{ run.reflection.conclusion || '—' }}</td><td>{{ other?.reflection.conclusion || '—' }}</td></tr>
        <tr><th>学习任务</th><td>{{ learningCount(run) }}</td><td>{{ other ? learningCount(other) : '—' }}</td></tr>
        <tr><th>真实观测</th><td>未提供</td><td>{{ other ? '未提供' : '—' }}</td></tr>
      </tbody>
    </table>
  </div>
  <LearningRecords :run="run" :content="content" />
  <details class="log-details" open>
    <summary>操作时间线 · {{ run.events.length }} 项</summary>
    <ol class="event-log">
      <li v-for="ev in run.events" :key="ev.at + ev.action">
        <time>{{ new Date(ev.at).toLocaleTimeString('zh-CN') }}</time>
        <div><strong>{{ ev.action }}</strong><p>{{ ev.detail }}</p></div>
      </li>
      <li v-if="!run.events.length">尚无操作记录。</li>
    </ol>
  </details>
  <p class="fine-print">记录保存在当前浏览器，最多12份。导出 JSON 包含历史记录与 AI 对话；请勿输入个人敏感信息。</p>
</template>
