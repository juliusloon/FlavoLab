<script setup>
import {ROUTES} from '../../services/courseJourney.js'
defineProps({compact:{type:Boolean,default:false}})
const emit=defineEmits(['navigate'])
</script>
<template>
 <aside class="legacy-course-bridge" :class="{'legacy-course-bridge-compact':compact}" aria-label="历史学习资料与当前实验">
  <div><strong>历史学习资料与笔记</strong><p>这里保留原三篇文献的阅读、摘录和旧实验记录。历史编号沿用原记录；当前实验按所选任务开展，无需完成三篇旧练习。</p><p v-if="!compact" class="legacy-course-routes"><span v-for="r in ROUTES" :key="r.id">{{r.code}} {{r.name}}</span></p><p v-if="!compact">主要比较：R1 与 R3（加糖）；R2 与 R4（去糖）。工程菌为拓展选做。</p></div>
  <a href="/#/experiments?view=tasks" @click="emit('navigate')">进入当前实验任务 →</a>
 </aside>
</template>
<style scoped>
.legacy-course-bridge {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  padding: 14px 0 18px;
  margin-bottom: 22px;
  border-bottom: 1px solid var(--line, #d6e2dc);
  color: var(--ink, #203f35);
}

.legacy-course-bridge strong {
  font-size: 14px;
}

.legacy-course-bridge p {
  font-size: 12px;
  line-height: 1.7;
  margin: 4px 0;
  color: var(--muted, #61796d);
}

.legacy-course-bridge a {
  flex: none;
  font-size: 13px;
  color: var(--teal, #176b5b);
  text-underline-offset: 4px;
}

.legacy-course-routes {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 18px;
}

.legacy-course-bridge-compact {
  flex: none;
  margin: 0 48px 10px 52px;
  padding: 10px 14px;
  background: var(--white, #fff);
  border-radius: 10px;
}

.legacy-course-bridge-compact p {
  margin-bottom: 0;
}

@media (max-width: 700px) {
  .legacy-course-bridge {
    align-items: flex-start;
    flex-direction: column;
    gap: 8px;
  }

  .legacy-course-bridge-compact {
    margin-left: 42px;
    margin-right: 36px;
  }

  .legacy-course-bridge-compact p {
    font-size: 11px;
  }
}
</style>
