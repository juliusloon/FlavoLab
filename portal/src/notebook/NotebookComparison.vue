<script setup>
import StudyTabs from '../components/papers/StudyTabs.vue'
import StudyMatrix from '../components/papers/StudyMatrix.vue'
import RouteAnalysis from '../components/papers/RouteAnalysis.vue'
const props = defineProps({ content: { type: Object, required: true }, run: { type: Object, required: true }, state: { type: Object, required: true }, onOpenTab: { type: Function, default: null } })
const run = { ...props.run, stage: 0 }
</script>
<template>
  <header class="notebook-comparison-heading"><h2>异槲皮苷的三条制备路线</h2><StudyTabs :route-id="state.comparison === 'analysis' ? 'analysis' : null" @select="state.comparison = $event" /></header>
  <RouteAnalysis v-if="state.comparison === 'analysis'" :content="content" />
  <StudyMatrix v-else :run="run" :content="content" notebook @notebook="id => $props.onOpenTab && $props.onOpenTab(id)" />
</template>
