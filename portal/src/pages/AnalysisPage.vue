<script setup>
defineOptions({ inheritAttrs: false })
import { CALC_WHITELIST, compute } from '@lab/analysis-engine.js'
import EvidenceCatalog from '../components/analysis/EvidenceCatalog.vue'
import EvidenceDetail from '../components/analysis/EvidenceDetail.vue'

const props = defineProps({
  state: { type: Object, required: true },
  content: { type: Object, required: true },
  literatureCatalog: { type: Object, required: true },
  onNotebookToFinal: { type: Function, default: null },
  onEvidenceSelect: { type: Function, default: null },
})

const routeSource = { R1: 'Pei2019', R2: 'Zhang2015', R3: 'Niu2024' }
const run = props.state.current
const n = run.notebook
const entries = props.literatureCatalog.evidence
const selected = entries.find(x => x.evidence_id === n.analysisDraft.evidenceId) || entries.find(x => x.source_id === routeSource[run.route])
const calculations = CALC_WHITELIST.filter(x => x.evidenceIds.includes(selected.evidence_id))
const records = Object.fromEntries(props.content.data_query.records.map(r => [r.id, r]))
const calc = calculations.find(x => x.id === n.analysisDraft.calculationId)
const result = calc ? compute(calc.id, records) : null
const routeInquiry = props.content.notebook.route_inquiry[run.route]?.question || ''
</script>

<template>
  <article class="literature-analysis">
    <header class="nb-heading">
      <div>
        <p class="eyebrow">第五模块 · 文献实验数据</p>
        <h1>从图表到证据链</h1>
        <p>先深入{{ run.route }}，再提取另外两条路线的核心证据。已写入 {{ n.analysis.entries.length }} 条。</p>
      </div>
      <a class="button secondary" href="#/notebook">回到实验笔记本</a>
    </header>
    <p class="analysis-honesty">下方是文献报告值与学生的文献计算。操作台没有生成本次化学测量。</p>
    <p>{{ routeInquiry }}</p>
    <div class="analysis-layout">
      <EvidenceCatalog :entries="entries" :selected-id="selected.evidence_id" :on-evidence-select="onEvidenceSelect" />
      <EvidenceDetail :selected="selected" :records="records" :n="n" :calculations="calculations" :result="result" />
    </div>
    <div class="actions end"><button class="button primary" data-action="nb-to-final" @click.stop="onNotebookToFinal && onNotebookToFinal()">续写讨论与最终报告 →</button></div>
  </article>
</template>
