<script setup>
import JourneyFirstExperiment from '../components/routeselect/JourneyFirstExperiment.vue'
import LegacyFirstExperiment from '../components/routeselect/LegacyFirstExperiment.vue'

defineOptions({ inheritAttrs: false })

const props = defineProps({
  state: { type: Object, required: true },
  onNotebookTab: { type: Function, default: null },
})

const run = props.state.current
const journey = run.journeyVersion === 1
const final = run.analysisReviewed || !!run.notebook.finalSubmission
</script>

<template>
  <JourneyFirstExperiment v-if="journey" :on-notebook-tab="onNotebookTab" />
  <LegacyFirstExperiment v-else :final="final" :on-notebook-tab="onNotebookTab" />
</template>
