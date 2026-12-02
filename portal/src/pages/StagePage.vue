<script setup>
import JourneyAnalysisEntry from '../components/stage/JourneyAnalysisEntry.vue'
import JourneyCompleteEntry from '../components/stage/JourneyCompleteEntry.vue'
import PlanEntry from '../components/stage/PlanEntry.vue'

defineOptions({ inheritAttrs: false })

const props = defineProps({
  state: { type: Object, required: true },
  content: { type: Object, required: true },
  developerMode: { type: Boolean, default: false },
  onNotebookTab: { type: Function, default: null },
})

const run = props.state.current
const journey = run.journeyVersion === 1
const final = run.analysisReviewed || !!run.notebook.finalSubmission
</script>

<template>
  <JourneyAnalysisEntry v-if="journey && run.stage === 4" :run="run" :content="content" :on-notebook-tab="onNotebookTab" />
  <section v-else-if="props.developerMode && run.stage === 5" class="nb-entry"><span class="eyebrow">开发预览</span><h1>预览综合实验报告</h1><p>当前为临时预览，实验和文献记录仍以实际保存内容为准。</p><button class="button primary" data-notebook="report">打开综合实验报告 →</button></section>
  <JourneyCompleteEntry v-else-if="journey && run.stage === 5" :on-notebook-tab="onNotebookTab" />
  <PlanEntry v-else :final="final" :on-notebook-tab="onNotebookTab" />
</template>
