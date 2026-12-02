<script setup>
defineProps({ onNotebookTab: { type: Function, default: null } })
</script>

<template>
  <section class="nb-entry"><span class="eyebrow">三篇实验已完成</span><h1>比较三篇研究的结果</h1><p>查看报告中各篇的实验记录、文献数据和适用范围，再核对系统整理的比较与结论。</p><button class="button primary" data-notebook="report" @click.stop="onNotebookTab && onNotebookTab('report')">打开综合实验报告 →</button></section>
</template>
