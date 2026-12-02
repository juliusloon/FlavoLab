<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import StudyTabs from '../papers/StudyTabs.vue'
import StudyMatrix from '../papers/StudyMatrix.vue'
import RouteAnalysis from '../papers/RouteAnalysis.vue'
import { evidence } from '../../stores/evidence.js'

const dialogEl = ref(null)

const title = computed(() => evidence.tab === 'analysis' ? '三路线分析与结论反思' : '三篇论文 · 当前阶段对照')

watch(() => evidence.open, async open => {
  await nextTick()
  if (open && dialogEl.value && !dialogEl.value.open) dialogEl.value.showModal()
})

function close() { dialogEl.value?.close() }
function select(tab) { evidence.tab = tab === 'analysis' ? 'analysis' : null }
</script>

<template>
  <dialog id="evidence-dialog" ref="dialogEl" aria-labelledby="evidence-title">
    <template v-if="evidence.run">
      <header class="dialog-heading"><div><h2 id="evidence-title">{{ title }}</h2></div><button class="close-button" data-close-dialog aria-label="关闭论文对照" @click.stop="close">×</button></header>
      <StudyTabs :route-id="evidence.tab" @select="select" />
      <StudyMatrix v-if="evidence.tab !== 'analysis'" :run="evidence.run" :content="evidence.content" @open-change="evidence.onPaperOpen && evidence.onPaperOpen($event)" />
      <RouteAnalysis v-else :content="evidence.content" />
    </template>
  </dialog>
</template>
