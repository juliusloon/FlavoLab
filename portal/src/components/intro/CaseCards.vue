<script setup>
import { legacyRouteCode } from '../../services/routeDisplay.js'

import RouteDiagram from './RouteDiagram.vue'
import ArrowIcon from './ArrowIcon.vue'

const props = defineProps({
  onRecordCase: { type: Function, default: null },
  onNotebookTab: { type: Function, default: null },
  run: { type: Object, required: true },
  content: { type: Object, required: true },
  compact: { type: Boolean, default: false },
  notebook: { type: Boolean, default: false },
})

const concepts = { R1: ['加一个糖', '体外双酶协作'], R2: ['去掉末端鼠李糖', '保留目标葡萄糖基'], R3: ['让细胞完成转化', '外加底物 · 胞内供体'] }
function handle(route) {
  if (notebook) {
    props.onNotebookTab && props.onNotebookTab(route.source_id)
  } else {
    props.onRecordCase && props.onRecordCase(route.id)
  }
}
const sourceOf = route => props.content.sources.find(s => s.source_id === route.source_id)
const selected = route => props.run.route === route.id && props.run.exploration?.routeChosen
</script>

<template>
  <div :class="'case-cards' + (compact ? ' compact' : '')">
    <button v-for="route in content.routes" :key="route.id" :class="'case-card ' + route.id + (selected(route) ? ' selected' : '')" :data-notebook="notebook ? route.source_id : null" :data-case="notebook ? null : route.id" @click.stop="handle(route)" :aria-label="'探索' + route.name + '，' + sourceOf(route).label">
      <div class="case-card-top"><span class="route-code">{{ legacyRouteCode(route.id) }}</span><span>{{ sourceOf(route).label }}</span></div>
      <RouteDiagram :route-id="route.id" />
      <h3>{{ route.name }}</h3>
      <p>{{ concepts[route.id][0] }}</p>
      <span class="case-open">探索这项研究 <ArrowIcon /></span>
    </button>
  </div>
</template>
