<script setup>
import { journeyRoute, journeyRouteComplete, journeyComplete } from '@lab/lab-state.js'
import PaperTask from './PaperTask.vue'
import PaperPlan from './PaperPlan.vue'
import PaperAnalysis from './PaperAnalysis.vue'
const props = defineProps({ paper: { type: Object, required: true }, run: { type: Object, required: true }, content: { type: Object, required: true }, catalog: { type: Object, required: true }, saveExcerpt: { type: Function, required: true }, updateField: { type: Function, required: true }, onOpenTab: { type: Function, default: null }, onToFinal: { type: Function, default: null }, onPaperStart: { type: Function, default: null }, onPaperHint: { type: Function, default: null }, onPaperReview: { type: Function, default: null }, onSummarize: { type: Function, default: null } })
const routeId = props.paper.route.id
const session = journeyRoute(props.run, routeId)
const done = journeyRouteComplete(props.run, routeId)
const remaining = props.content.routes.filter(route => !journeyRouteComplete(props.run, route.id))
const label = route => props.content.sources.find(source => source.source_id === route.source_id).label
</script>
<template>
  <section v-if="run.journeyVersion === 1 && run.route !== routeId" class="paper-work"><span class="eyebrow">本篇实验</span><h3>{{ session ? '继续这篇实验' : '从这篇开始实验' }}</h3><p>先读原理和方法，再按计划操作并分析结果。{{ session ? '此前的草稿和操作记录已保存。' : '你可以自行决定三篇的完成顺序。' }}</p><button class="button primary" :data-paper-start="routeId">{{ session ? '继续本篇' : '选择这篇文献' }} → @click.stop="onPaperStart && onPaperStart(routeId)"></button></section>
  <section v-else-if="run.journeyVersion === 1" class="paper-work"><span class="eyebrow">文献探索 · {{ paper.source.label }}</span><h3>边读文献，边完成实验</h3><p>按原文定位阅读并记录来源；摘录 AI 核对可选，不影响方案、分析或报告进度。</p><PaperTask id="principle" :route-id="routeId" :run="run" :source="paper.source" :save-excerpt="saveExcerpt" :on-paper-hint="onPaperHint" :on-paper-review="onPaperReview" /><PaperTask id="scheme" :route-id="routeId" :run="run" :source="paper.source" :save-excerpt="saveExcerpt" :on-paper-hint="onPaperHint" :on-paper-review="onPaperReview" /><PaperPlan :run="run" :content="content" :route-id="routeId" :update-field="updateField" /><PaperTask id="results" :route-id="routeId" :run="run" :source="paper.source" :save-excerpt="saveExcerpt" :on-paper-hint="onPaperHint" :on-paper-review="onPaperReview" /><PaperAnalysis v-if="run.operation === 'sampled'" :run="run" :source="paper.source" :content="content" :catalog="catalog" :update-field="updateField" :on-to-final="onToFinal" :on-summarize="onSummarize" /><div v-if="done" class="paper-next"><strong>本篇已完成</strong><p>{{ journeyComplete(run) ? '三篇实验均已完成，可以回到报告比较结果。' : '继续选择尚未完成的文献。' }}</p><div class="actions"><button v-for="route in remaining" :key="route.id" class="button secondary" :data-paper-start="route.id" @click.stop="onPaperStart && onPaperStart(route.id)">{{ label(route) }} →</button><button class="text-button" data-notebook="report" @click.stop="onOpenTab && onOpenTab('report')">回到总报告</button></div></div></section>
</template>
