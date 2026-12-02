<script setup>
const props = defineProps({
  onNotebookTab: { type: Function, default: null },
  run: { type: Object, required: true },
  content: { type: Object, required: true },
})

const route = props.content.routes.find(x => x.id === props.run.route)
const source = props.content.sources.find(s => s.source_id === route.source_id)
</script>

<template>
  <section class="nb-entry"><span class="eyebrow">文献结果与分析</span><h1>回到这篇文献，整理实验结果</h1><p>在 PDF 旁找到结果和鉴定证据，回看原文中的结果与鉴定证据，再整理文献数据。操作台没有生成本次样品的实测结果。</p><button class="button primary" :data-notebook="route.source_id" @click.stop="onNotebookTab && onNotebookTab(route.source_id)">继续阅读 {{ source.label }} →</button></section>
</template>
