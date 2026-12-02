<script setup>
import { computed } from 'vue'
import { STAGES } from '@lab/lab-state.js'
import StudyTabs from '../components/papers/StudyTabs.vue'
import StudyMatrix from '../components/papers/StudyMatrix.vue'
import RouteAnalysis from '../components/papers/RouteAnalysis.vue'

const emit = defineEmits(['paper-open', 'compare-tab'])
const props = defineProps({
  state: { type: Object, required: true },
  content: { type: Object, required: true },
  page: { type: Object, required: true },
})

const run = computed(() => ({ ...props.state.current, stage: props.page.stage }))
const routeId = computed(() => props.page.tab === 'analysis' ? 'analysis' : null)
</script>

<template>
  <div class="fg-return-row"><button class="text-button" type="button" data-page-back data-fallback="#/home">← 返回上一页</button><a href="./index.html#/resume">继续当前练习 <svg :class="'icon '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg></a></div>
  <header class="fg-page-header"><div><h1>论文对照</h1></div></header>
  <nav class="fg-local-nav" aria-label="论文对照阶段">
    <a v-for="(title, i) in STAGES" :key="i" :href="`#/papers?stage=${i}${page.tab === 'analysis' ? '&tab=analysis' : ''}`" :aria-current="page.stage === i ? 'page' : null">{{ i + 1 }} {{ title }}</a>
  </nav>
  <div class="fg-paper-page">
    <StudyTabs :route-id="routeId" @select="emit('compare-tab', $event)" />
    <StudyMatrix v-if="routeId !== 'analysis'" :run="run" :content="content" @open-change="emit('paper-open', $event)" />
    <RouteAnalysis v-else :content="content" />
  </div>
</template>
