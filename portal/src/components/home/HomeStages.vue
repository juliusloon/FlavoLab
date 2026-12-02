<script setup>
defineProps({
  stages: { type: Array, required: true },
})
</script>

<template>
  <section class="home-flow home-existing"><h2>实验阶段</h2><ol class="home-stages"><li v-for="stage in stages" :key="stage.num"><a v-if="stage.available" :href="'#' + stage.path"><span class="home-stage-icon" v-html="stage.inner"></span><strong>{{ stage.name }}</strong></a><div v-else aria-disabled="true" title="完成上一步骤后解锁"><span class="home-stage-icon" v-html="stage.inner"></span><strong>{{ stage.name }}</strong><small>完成上一步骤后解锁</small></div></li></ol></section>
</template>
