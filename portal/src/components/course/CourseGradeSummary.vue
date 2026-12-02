<script setup>
import { computed } from 'vue'
import { gradeDisplay, gradeOf, syncGrade } from '../../services/courseGrade.js'

const props = defineProps({ record:Object })
const state = computed(() => gradeOf(props.record.plan.runId))
const grade = computed(() => gradeDisplay(state.value.data))
</script>

<template>
  <section class="result-grade" aria-label="本轮评分">
    <div class="result-grade-live" aria-live="polite" aria-atomic="true">
      <template v-if="grade">
        <div class="result-grade-label">
          <h2>{{ grade.label }}</h2>
          <small v-if="grade.historical">历史评分</small>
        </div>
        <p class="result-grade-value"><strong>{{ grade.total }}</strong> <span>/ {{ grade.max }}</span></p>
        <p v-if="grade.status" class="result-grade-status">{{ grade.status }}</p>
      </template>
      <p v-else-if="state.error" class="result-grade-status">{{ state.error }}</p>
      <p v-else class="result-grade-status">正在生成基础评分…</p>
    </div>
    <button v-if="!grade&&state.error" type="button" class="text-button" @click="syncGrade(record,{refresh:true})">重试评分</button>
  </section>
</template>

<style scoped>
.result-grade {
  min-width: 0;
  min-height: 104px;
  box-sizing: border-box;
  padding: 12px 16px;
  border: 1px solid #bad6cc;
  border-left: 4px solid #287458;
  border-radius: 9px;
  background: #eaf4ef;
  color: #153e31;
}
.result-grade-label { display: flex; gap: 6px 12px; flex-wrap: wrap; justify-content: space-between; align-items: baseline; }
.result-grade-label h2 { margin: 0; font-size: 15px; font-weight: 650; }
.result-grade-label small, .result-grade-status { margin: 3px 0 0; color: #36594c; font-size: 13px; }
.result-grade-value { display: flex; align-items: baseline; gap: 8px; margin: 4px 0 0; font-variant-numeric: tabular-nums; }
.result-grade-value strong { font-size: 42px; line-height: 1.1; font-weight: 700; }
.result-grade-value span { color: #36594c; font-weight: 600; font-size: 20px; }
</style>
