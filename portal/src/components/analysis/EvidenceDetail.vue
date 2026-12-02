<script setup>
import AnalysisForm from './AnalysisForm.vue'

defineProps({
  selected: { type: Object, required: true },
  records: { type: Object, required: true },
  n: { type: Object, required: true },
  calculations: { type: Array, required: true },
  result: { type: Object, default: null },
})
</script>

<template>
  <section class="evidence-detail">
    <h2>{{ selected.evidence_id }} · {{ selected.figure || selected.kind }} {{ selected.panel || '' }}</h2>
    <p>{{ selected.locator }}</p>
    <p><a class="button secondary" :href="selected.view.url" target="_blank" rel="noopener noreferrer">{{ selected.source_id === 'Niu2024-SI1' ? '在出版方打开SI原始DOCX' : '查看PDF原页' }} ↗</a></p>
    <p v-if="selected.source_id === 'Niu2024-SI1'">此SI未纳入本项目公开再分发范围。图S1–S4与表S1–S3在官方DOCX中查阅；表中序列/引物载荷不复制到本页。</p>
    <iframe v-else :title="selected.evidence_id + '原文页'" :src="selected.view.url" loading="lazy"></iframe>
    <dl>
      <div><dt>本项分析</dt><dd>{{ selected.analysis_task }}</dd></div>
      <div><dt>实验组</dt><dd>{{ selected.condition_group_ids?.join('、') || '回原图逐组核对' }}</dd></div>
      <div><dt>可支持</dt><dd>{{ selected.supports }}</dd></div>
      <div><dt>不可支持</dt><dd>{{ selected.cannot_support }}</dd></div>
      <div><dt>数据性质</dt><dd>{{ selected.data_nature }}</dd></div>
    </dl>
    <details v-for="id in selected.dq_refs" :key="id"><summary>{{ id }} · {{ records[id].title }}</summary><p>{{ records[id].value }}</p><p>{{ records[id].conditions }}</p><p>{{ records[id].location }}</p><p>{{ records[id].boundary || '' }}</p><ul v-if="records[id].measurements?.length"><li v-for="(m, i) in records[id].measurements" :key="i">{{ m.role }}：{{ String(m.value) }} {{ m.unit }}（{{ m.data_nature || '原文报告值' }}）</li></ul></details>
    <AnalysisForm :n="n" :selected="selected" :calculations="calculations" :result="result" />
  </section>
</template>
