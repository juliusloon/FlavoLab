<script setup>
defineProps({ run: { type: Object, required: true } })
</script>
<template>
  <section class="nb-plan-summary"><h2>已确认的执行计划</h2><p>{{ run.notebook.confirmedVersion?.id || '待确认' }} · {{ run.plan.conditionGroupId }}</p><dl><template v-for="(value, key) in run.plan" :key="key"><div v-if="value"><dt>{{ key }}</dt><dd>{{ value }}</dd></div></template></dl><p>{{ run.planEvidenceMatch?.summary || '' }}</p><a class="button secondary" href="#/notebook">回笔记本修改条件与记录偏差</a></section>
</template>
