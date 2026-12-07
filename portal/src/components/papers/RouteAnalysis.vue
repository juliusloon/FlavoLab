<script setup>
import { legacyRouteCode, legacyRouteText } from '../../services/routeDisplay.js'

const props = defineProps({
  content: { type: Object, required: true },
})

const a = props.content.learning.route_analysis
const h = a.history_hits
</script>

<template>
  <section class="route-analysis" data-route-analysis><div class="analysis-status"><span>原文报告值 · 非本次观测</span></div><div class="analysis-summary"><article v-for="r in content.routes" :key="r.id" :class="r.id"><span>{{ legacyRouteCode(r.id) }}</span><h3>{{ r.name }}</h3><p>{{ a.route_summary[r.id] }}</p></article></div><details class="analysis-reported" open><summary>文献报告值（原文报告，非本次观测）</summary><div class="analysis-table-wrap"><table class="analysis-table analysis-results-table"><thead><tr><th scope="col">路线</th><th scope="col">条目</th><th scope="col">报告值</th><th scope="col">原文条件</th><th scope="col">来源</th><th scope="col">边界</th></tr></thead><tbody><tr v-for="(x, i) in a.reported_results" :key="i"><td>{{ legacyRouteText(x.route) }}</td><th scope="row">{{ x.label }}</th><td>{{ x.value }}</td><td>{{ x.context }}</td><td>{{ x.source }}</td><td>{{ x.caveat }}</td></tr></tbody></table></div></details><details class="analysis-fields" open><summary>路线条件对照</summary><div class="analysis-table-wrap"><table class="analysis-table"><thead><tr><th scope="col">字段</th><th scope="col">R3 · Pei 2019</th><th scope="col">R4 · Zhang 2015</th><th scope="col">R3 拓展 · Niu 2024</th></tr></thead><tbody><tr v-for="row in a.field_comparison" :key="row.id"><th scope="row">{{ row.field }}</th><td>{{ row.R1 }}</td><td>{{ row.R2 }}</td><td>{{ row.R3 }}</td></tr></tbody></table></div></details><details class="analysis-history"><summary>21条历史候选的证据记录</summary><p>共 {{ h.total }} 条：{{ h.withheld_unlicensed }} 条结果值未授权、{{ h.missing }} 条元数据缺失；方向确认 {{ h.direction_confirmed }} 条、酶促性确认 {{ h.enzyme_status_confirmed }} 条，独立研究去重 {{ h.dedup_completed ? '已完成' : '未完成' }}。</p><p>{{ h.note }}</p></details><div class="analysis-columns"><section><h3>目前可以支持</h3><ul><li v-for="(item, i) in a.can_support" :key="i">{{ item }}</li></ul></section><section><h3>仍不能得出</h3><ul><li v-for="(item, i) in a.cannot_conclude" :key="i">{{ item }}</li></ul></section><section><h3>下一步与证据缺口</h3><ul><li v-for="(item, i) in a.next_steps" :key="i">{{ item }}</li></ul></section></div></section>
</template>
