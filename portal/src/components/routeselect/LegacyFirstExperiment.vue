<script setup>
const props = defineProps({
  onNotebookTab: { type: Function, default: null },
  final: { type: Boolean, required: true },
})
</script>

<template>
  <div v-if="!final" class="task-view first-experiment"><div class="task-narrative"><section class="nb-entry"><h1>从文献到你的实验计划</h1><p>打开实验笔记本的第一页填写七节预习报告。可切换到文献页核对原文，确认计划后进入操作台演练。</p><button class="button primary" data-notebook="report" @click.stop="onNotebookTab && onNotebookTab('report')">填写预习报告 →</button></section></div><aside class="task-rail first-experiment-guide"><span class="intro-guide-step">实验历程 · 01</span><h3>预习与路线</h3><p>从笔记本中的三篇文献开始，比较制备路线，记录思考并设计你的实验方案。</p></aside></div>
  <section v-else class="nb-entry"><h1>完成实验报告</h1><p>在实验笔记本的第一页续写讨论、结论与改进，提交同一份报告。</p><button class="button primary" data-notebook="report" @click.stop="onNotebookTab && onNotebookTab('report')">续写实验报告 →</button></section>
</template>
