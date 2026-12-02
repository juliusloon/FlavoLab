<script setup>
const props = defineProps({
  onNotebookTab: { type: Function, default: null },
  final: { type: Boolean, default: false },
})
</script>

<template>
  <section class="nb-entry"><h1>{{ props.final ? '完成实验报告' : '从文献到你的实验计划' }}</h1><p>{{ props.final ? '在实验笔记本的第一页续写讨论、结论与改进，提交同一份报告。' : '打开实验笔记本的第一页填写七节预习报告。可切换到文献页核对原文，确认计划后进入操作台演练。' }}</p><button class="button primary" data-notebook="report" @click.stop="onNotebookTab && onNotebookTab('report')">{{ props.final ? '续写实验报告' : '填写预习报告' }} →</button></section>
</template>
