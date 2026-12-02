<script setup>
defineProps({ onUpgradeLegacy: { type: Function, default: null } })
defineOptions({ inheritAttrs: false })
</script>
<template>
  <section class="experiment-notebook"><h1>历史练习记录</h1><p>该记录沿用旧形成性评分版本，原作答、操作和阅读笔记已保留。开始笔记本流程后，原记录将保存为历史快照。</p><button class="button primary" data-action="nb-upgrade" @click.stop="onUpgradeLegacy && onUpgradeLegacy()">保留旧档，开始实验笔记本</button><a class="button secondary" href="#/records">查看或导出历史记录</a></section>
</template>
