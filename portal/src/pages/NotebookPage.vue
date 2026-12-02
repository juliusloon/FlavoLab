<script setup>
// Vue counterpart of notebookEntry(run) in portal/src/lab/engine.js. Branch
// order mirrors the legacy dispatch chain exactly; interaction stays delegated
// to the engine via data-action / data-notebook attributes.
import { computed } from 'vue'
import LegacyEntry from '../components/notebook/LegacyEntry.vue'
import StageFourEntry from '../components/notebook/StageFourEntry.vue'
import DevPreviewEntry from '../components/notebook/DevPreviewEntry.vue'
import JourneyCompleteEntry from '../components/notebook/JourneyCompleteEntry.vue'
import JourneyIntroEntry from '../components/notebook/JourneyIntroEntry.vue'
import PlanEntry from '../components/notebook/PlanEntry.vue'

const props = defineProps({
  state: { type: Object, required: true },
  content: { type: Object, required: true },
  developerMode: { type: Boolean, default: false },
})

const run = props.state.current
const final = computed(() => Boolean(run.analysisReviewed || run.notebook.finalSubmission))
const branch = computed(() => {
  if (run.scoringVersion !== 'notebook-100-v1') return 'legacy'
  if (run.journeyVersion === 1 && run.stage === 4) return 'stage4'
  if (props.developerMode && run.stage === 5) return 'dev'
  if (run.journeyVersion === 1 && run.stage === 5) return 'journey5'
  if (run.journeyVersion === 1 && run.stage === 0) return 'journey0'
  return !final.value && run.stage === 0 ? 'planWrapped' : 'plan'
})
</script>

<template>
  <div class="fg-return-row">
    <button class="text-button" type="button" data-page-back data-fallback="#/home">← 返回上一页</button>
    <a href="./index.html#/resume">继续当前练习 <svg :class="'icon '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg></a>
  </div>
  <LegacyEntry v-if="branch === 'legacy'" />
  <StageFourEntry v-else-if="branch === 'stage4'" :run="run" :content="content" />
  <DevPreviewEntry v-else-if="branch === 'dev'" />
  <JourneyCompleteEntry v-else-if="branch === 'journey5'" />
  <JourneyIntroEntry v-else-if="branch === 'journey0'" />
  <PlanEntry v-else :wrapped="branch === 'planWrapped'" :final="final" />
</template>
