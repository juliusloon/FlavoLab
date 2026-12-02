<script setup>
const props = defineProps({
  run: { type: Object, required: true },
  content: { type: Object, required: true },
})

const entries = Object.entries(props.run.learning?.entries ?? {})
const titles = new Map(props.content.learning?.steps.map(t => [t.id, t.title]) ?? [])
const independent = Object.entries(props.run.learning?.independent ?? {})
</script>

<template>
  <details v-if="entries.length" class="log-details learning-records" open>
    <summary>学习任务记录 · {{ entries.length }} 项</summary>
    <article v-for="[id, x] in entries" :key="id">
      <h3>{{ id }} · {{ titles.get(id) ?? '学习任务' }} <small>{{ x.status === 'recorded' ? '已记录' : '草稿' }}</small></h3>
      <p>{{ x.note }}</p>
      <p v-if="x.feedback" class="muted">{{ x.feedback }}</p>
    </article>
    <h3>首次独立判断</h3>
    <p v-for="[id, x] in independent" :key="id">{{ id }}{{ ['05', '06'].includes(id) ? '（旧版编号）' : '' }} · {{ x.route }}：{{ x.note }}</p>
    <p v-if="!independent.length" class="muted">尚无独立判断记录。</p>
  </details>
</template>
