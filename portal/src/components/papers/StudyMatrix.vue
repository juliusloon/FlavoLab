<script setup>
import { legacyRouteCode, legacyRouteText } from '../../services/routeDisplay.js'

import RouteDiagram from './RouteDiagram.vue'
import PaperView from './PaperView.vue'

const emit = defineEmits(['open-change', 'notebook'])
const props = defineProps({
  run: { type: Object, required: true },
  content: { type: Object, required: true },
  notebook: { type: Boolean, default: false },
})

const stageOf = r => props.content.case_studies?.find(x => x.route_id === r.id)?.stages.find(x => x.stage === props.run.stage)
const studyOf = r => props.content.case_studies?.find(x => x.route_id === r.id)
const sourceOf = r => props.content.sources.find(x => x.source_id === r.source_id)
const fields = [
  ...(props.notebook ? [
    ['起始底物', 'substrate', r => props.content.learning.route_analysis.field_comparison.find(row => row.id === 'C01')[r.id]],
    ['糖基变化', 'direction', r => r.evidence.direction],
    ['催化体系', 'catalyst', r => r.system],
    ['糖供体', 'donor', r => r.evidence.donor],
  ] : []),
  ['研究方法', 'solution', r => stageOf(r)?.solution || r.system],
  ['条件与对照', 'conditions', r => stageOf(r)?.conditions || r.evidence.donor],
  ['待检验假说', 'hypothesis', r => stageOf(r)?.hypothesis || studyOf(r)?.hypothesis || '待提出'],
  ['文献证据', 'evidence', r => stageOf(r)?.evidence || r.evidence.reported_evidence],
  ['仍需核对', 'boundary', r => stageOf(r)?.limitation || r.evidence.boundary],
]
</script>

<template>
  <div class="study-matrix"><div class="matrix-inner"><div class="matrix-head"><div class="matrix-corner" aria-hidden="true"></div><article v-for="r in content.routes" :key="r.id" :class="`study ${r.id}`"><div class="study-title"><span>{{ legacyRouteCode(r.id) }}</span><div><h3>{{ r.name }}</h3><button v-if="notebook" type="button" class="text-button" :data-notebook="r.source_id" @click.stop="emit('notebook', r.source_id)">{{ sourceOf(r).label }} <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg></button><a v-else :href="`https://doi.org/${sourceOf(r).doi}`" target="_blank" rel="noopener noreferrer">{{ sourceOf(r).label }} <svg :class="'icon '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg></a></div></div><RouteDiagram :route-id="r.id" /><h4>{{ stageOf(r)?.title || studyOf(r)?.title || r.name }}</h4></article></div><div v-for="[label, key, get] in fields" :key="key" class="matrix-row" :data-field="key"><div class="matrix-label">{{ label }}</div><div v-for="r in content.routes" :key="r.id" class="matrix-cell">{{ get(r) }}</div></div><div class="matrix-row" data-field="locator"><div class="matrix-label">原文位置</div><div v-for="r in content.routes" :key="r.id" class="matrix-cell"><p class="study-locator">{{ stageOf(r)?.source_locator || sourceOf(r).source_locator }}</p></div></div><div v-if="!notebook" class="matrix-row matrix-paper"><div class="matrix-label">论文 PDF 与要点</div><PaperView v-for="r in content.routes" :key="`${r.id}-${run.stage}`" @open-change="emit('open-change', $event)" :route="r" :source="sourceOf(r)" :summary="content.learning.route_analysis.route_summary[r.id]" /></div></div></div><section v-if="notebook" class="notebook-condition-comparison"><h3>文献条件与结果对照</h3><p>{{ content.case_page.comparison.note }}</p><div class="analysis-table-wrap"><table class="analysis-table"><thead><tr><th v-for="header in content.case_page.comparison.headers" :key="header" scope="col">{{ legacyRouteText(header) }}</th></tr></thead><tbody><tr v-for="(row, ri) in content.case_page.comparison.rows" :key="ri"><template v-for="(cell, i) in row" :key="i"><th v-if="i === 0" scope="row">{{ cell }}</th><td v-else>{{ cell }}</td></template></tr></tbody></table></div><p class="notebook-evidence-boundary">原文报告 · 非本次观测。不同底物、尺度与指标须按原条件解释，不能据此直接排名路线。</p></section>
</template>
