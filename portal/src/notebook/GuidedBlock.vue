<script setup>
import { computed } from 'vue'
import { journeyRoute } from '@lab/lab-state.js'
import { GUIDED_PROCEDURES } from './guidedData.js'
import ReportAudit from './ReportAudit.vue'
const props = defineProps({ run: { type: Object, required: true }, content: { type: Object, required: true }, route: { type: Object, required: true }, index: { type: Number, required: true }, kind: { type: String, required: true } })
const r = props.route, c = props.content
const session = computed(() => journeyRoute(props.run, r.id))
const n = computed(() => session.value?.notebook)
const source = c.sources.find(s => s.source_id === r.source_id)
const group = computed(() => c.notebook.condition_groups.find(x => x.id === n.value?.plan?.conditionGroupId))
const record = computed(() => c.data_query.records.find(x => x.id === group.value?.recordId))
const entries = computed(() => n.value?.analysis?.entries.filter(x => x.sourceId === r.source_id) || [])
const planValue = (value, unit = '') => !value || value === 'unknown' ? '未给出' : `${value}${unit ? ` ${unit}` : ''}`
const calc = x => `公式：${x.expression}\n代入：${x.substituted}\n结果：${x.result === null ? '无法计算' : x.result + ' ' + x.unit}。${x.note || ''}`
</script>
<template>
  <section class="guided-report-block"><h3>{{ kind === 'principle' ? '1' : kind === 'scheme' ? '2' : '3' }}.{{ index + 1 }} {{ source.label }} · {{ r.name }}</h3>
    <template v-if="kind === 'principle'"><p>{{ r.evidence.direction }} {{ r.evidence.catalyst }} {{ r.evidence.donor }}</p><p class="report-source-note">来源定位：{{ source.source_locator }}；以上为登记的路线摘要，请回到论文核对。</p></template>
    <template v-else-if="kind === 'scheme'"><template v-if="record"><p>{{ record.value }}</p><p class="report-source-note">条件来源：{{ record.location }}；{{ record.boundary || '' }}</p></template><p v-else>尚未选择文献实验组；可在原文定位处核对条件并填写方案。</p><p v-if="n?.plan">已保存计划：{{ n.plan.conditionGroupId || '自拟实验组' }}；反应体积 {{ planValue(n.plan.volume, 'mL') }}，{{ r.id === 'R3' ? '槲皮素投料浓度' : '底物浓度' }} {{ planValue(n.plan.concentration, r.id === 'R3' ? 'g/L' : 'mmol/L') }}，温度 {{ planValue(n.plan.temperature, '°C') }}，pH {{ planValue(n.plan.ph) }}，时长 {{ planValue(n.plan.duration, 'min') }}。</p><p>本实验的器材演练安排：</p><ol><li v-for="step in GUIDED_PROCEDURES[r.id]" :key="step">{{ step }}</li></ol></template>
    <template v-else-if="session?.operation === 'sampled'"><template v-if="entries.length"><template v-for="(entry, i) in entries" :key="i"><p>{{ entry.extraction }}</p><p v-if="entry.calculationReceipt">{{ calc(entry.calculationReceipt) }}</p><p>{{ entry.interpretation }}</p></template></template><p v-else>取样已完成；文献数据分析尚未写入。</p><p class="report-source-note">以上为文献证据或文献派生计算；器材演练没有生成本次样品的实测数据。</p></template><p v-else>完成器材演练并取样后，可写入文献数据与分析。当前没有本次样品的实测数据。</p>
    <ReportAudit :session="session" :kind="kind" :source="source" />
  </section>
</template>
