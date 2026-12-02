<script setup>
import {legacyRouteCode,legacyRouteText} from '../../services/routeDisplay.js'

// Port of the legacy `taskVisual(run, c, task)` from views/inquiry.js. Blocks
// that already exist as exported single-source renderers stay reused via
// v-html; only their private composition is replicated here.
import { ref, computed } from 'vue'
import { routeDiagram, caseCards, moleculeStage, identityDetail } from '@lab/views/inquiry.js'
import { inquiryTool } from '@lab/views/inquiry-tools.js'
import { innerOf } from './legacyHtml.js'

const props = defineProps({
  run: { type: Object, required: true },
  content: { type: Object, required: true },
  task: { type: Object, required: true },
  entry: { type: Object, required: true },
  onIdentitySelect: { type: Function, default: null },
  onChooseRoute: { type: Function, default: null },
})

const toolId = ['09', '17', '20'].includes(props.task.id) ? props.task.id : ''
const toolInner = toolId ? innerOf(inquiryTool(props.task.id, props.entry)) : ''

const cardsInner = innerOf(caseCards(props.run, props.content, { compact: true, notebook: true }))
const moleculeInner = innerOf(moleculeStage())
const selectedIdentity = ref(0)
const touched = ref(false)
// The legacy view ships an empty [data-structure-source] host on first render
// and drops it once a tile selection re-renders the detail panel.
const identityInner = computed(() => identityDetail(props.content, selectedIdentity.value) + (touched.value ? '' : '<div data-structure-source></div>'))
function selectIdentity(i) { touched.value = true; selectedIdentity.value = i; props.onIdentitySelect && props.onIdentitySelect(i) }

const route = props.content.routes.find(r => r.id === props.run.route)
const study = props.content.case_studies?.find(x => x.route_id === props.run.route)?.stages.find(x => x.stage === props.run.stage)
const labels = { R1: ['槲皮素', '异槲皮苷'], R2: ['芦丁', '异槲皮苷'], R3: ['外加槲皮素', '异槲皮苷'] }[props.run.route]
const diagramInner = innerOf(routeDiagram(props.run.route))
const diagramLabel = `${labels.join('转化为')}；字母块图为机制类别示意，非原子结构`
const showCompare = ![1, 5].includes(props.run.stage)
const identities = props.content.learning.identities
const ladder = [['01', '底物', '与路线起始原料一致'], ['02', '催化剂', '与加糖/去糖/全细胞对应'], ['03', '供体', '按路线选择外加、再生或胞内供给'], ['04', '方向', '能说清加糖或去糖过程']]
</script>

<template>
  <section v-if="toolId === '17'" class="inquiry-tool evidence-sorter" data-inquiry-tool="17" aria-labelledby="sorter-title" v-html="toolInner"></section>
  <section v-else-if="toolId === '09'" class="inquiry-tool hypothesis-builder" data-inquiry-tool="09" aria-labelledby="hypothesis-builder-title" v-html="toolInner"></section>
  <section v-else-if="toolId === '20'" class="inquiry-tool evidence-chain-tool" data-inquiry-tool="20" aria-labelledby="evidence-chain-title" v-html="toolInner"></section>
  <div v-else-if="task.id === '01'" class="task-molecule">
    <div class="molecule-stage" v-html="moleculeInner"></div>
    <div class="structure-notes"><span>苷元 <strong>槲皮素</strong></span><span>糖种 <strong>葡萄糖</strong></span><span>连接 <strong>3-O · β-D</strong></span></div>
  </div>
  <template v-else-if="task.id === '02'"><div class="identity-comparison" role="group" aria-label="选择分子结构"><button v-for="(x, i) in identities" :key="x.name" type="button" :class="`identity-tile ${i === selectedIdentity ? 'active' : ''}`" :data-identity="String(i)" aria-controls="identity-detail molecule-viewer" :aria-pressed="String(i === selectedIdentity)" @click.stop="selectIdentity(i)">{{ x.name }}</button></div><div class="identity-model molecule-stage"><div class="identity-overlay"><div id="identity-detail" class="identity-detail" aria-live="polite" v-html="identityInner"></div><div class="molecule-toolbar"><button class="text-button" data-molecule="highlight" aria-pressed="false">聚焦糖基</button><button class="text-button" data-molecule="reset">复位</button></div></div><div id="molecule-viewer" aria-label="分子结构查看器"><p class="molecule-loading">正在准备分子结构…</p></div></div></template>
  <template v-else-if="task.id === '03'">
    <div class="case-cards compact" v-html="cardsInner"></div>
    <div class="route-reading-entry"><button type="button" class="button secondary" data-notebook="compare">打开笔记本 · 三路线对照 <svg :class="'icon '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg></button><p>点击路线卡，阅读对应论文、解读与笔记。</p></div>
  </template>
  <section v-else-if="task.id === '04'" class="route-decision">
    <p>选择一条规划路线；点击论文卡片可回看原文与笔记。</p>
    <fieldset class="route-choice-field"><legend class="sr-only">规划路线</legend><div class="route-choice-buttons"><button v-for="r in content.routes" :key="r.id" type="button" class="button secondary" data-route-choice :data-choose-route="r.id" :aria-pressed="String(run.route === r.id)" @click.stop="onChooseRoute && onChooseRoute(r.id)">{{ legacyRouteCode(r.id) }} · {{ r.name }}{{ run.route === r.id ? ' ✓' : '' }}</button></div></fieldset>
    <div class="case-cards compact" v-html="cardsInner"></div>
  </section>
  <div v-else-if="task.id === '08'" class="evidence-ladder"><div v-for="[n, title, note] in ladder" :key="n"><span>{{ n }}</span><strong>{{ title }}</strong><p>{{ note }}</p></div></div>
  <div v-else class="task-route-context"><svg :class="`route-diagram ${run.route}`" viewBox="0 0 320 130" role="img" :aria-label="diagramLabel" v-html="diagramInner"></svg><div><strong>{{ route.name }} · {{ study?.title || task.title }}</strong><p>{{ study?.solution || route.system }}</p><button v-if="showCompare" class="text-button" data-action="compare">对照三篇论文 <svg :class="'icon '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg></button></div></div>
</template>
