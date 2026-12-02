<script setup>
import { ref } from 'vue'
import { foundationPercent, requestGrade } from '../../services/courseGrade.js'

const props = defineProps({ courseId:{type:String,required:true} })
const teacherCode = ref('')
const report = ref(null)
const points = ref('')
const comment = ref('')
const busy = ref(false)
const error = ref('')

async function request(action, extra={}) {
  busy.value = true
  error.value = ''
  try {
    report.value = await requestGrade({action,courseId:props.courseId,teacherCode:teacherCode.value,...extra})
  } catch (failure) { error.value = failure.message }
  finally { busy.value = false }
}
function finalize() {
  return request('course-finalize',{revision:report.value.revision,written:points.value,comment:comment.value})
}
function isCited(inquiry,run,reading) {
  return inquiry.evidence.includes(run.runId+'/'+run.sampleId+':'+reading.metric+':'+(reading.time??''))
}
</script>

<template>
  <section class="portfolio-review" aria-label="课程教师评阅材料">
    <form v-if="!report" @submit.prevent="request('course-teacher-read')">
      <label>教师评阅码<input type="password" v-model="teacherCode" autocomplete="off" maxlength="120" required /></label>
      <button type="submit" class="button primary" :disabled="busy">打开两组主探究</button>
    </form>
    <template v-else>
      <p>课程基础分 <strong>{{report.base}} / 65</strong></p>
      <section v-for="inquiry in report.inquiries" :key="inquiry.kind" class="review-inquiry">
        <h2>{{inquiry.kind==='glycosylation'?'R1 与 R3 · 槲皮素糖基化比较':'R2 与 R4 · 芦丁选择性水解比较'}}</h2>
        <h3>学生比较结论</h3><p class="review-text">{{inquiry.conclusion}}</p>
        <details v-for="run in inquiry.runs" :key="run.runId">
          <summary>{{run.label}} · 基础分 {{foundationPercent(run.base)}} / 100</summary>
          <p v-if="run.preparation" class="review-text">{{run.preparation}}</p>
          <p v-if="run.citation">{{run.citation}}</p>
          <p v-if="run.analysis" class="review-text">{{run.analysis}}</p>
          <ul>
            <li v-for="reading in run.readings" :key="[reading.metric,reading.time].join(':')">
              {{run.sampleId}} · {{reading.label}} · {{reading.time==null?'':reading.time+' min · '}}
              {{reading.precision==='read-from-figure'?'约 ':''}}{{reading.value}} {{reading.unit}} · {{reading.source}}
              <strong v-if="isCited(inquiry,run,reading)">已引用</strong>
            </li>
          </ul>
        </details>
      </section>
      <section class="review-inquiry">
        <h2>教师评阅</h2>
        <template v-if="report.final">
          <p>教师评阅 <strong>{{report.final.written}} / 35</strong> · 课程总评 <strong>{{report.final.total}} / 100</strong></p>
          <p v-if="report.final.comment" class="review-text">{{report.final.comment}}</p>
        </template>
        <form v-else @submit.prevent="finalize">
          <p>综合两组主探究，参考证据引用、路线比较、结论与改进，给出一次成绩。</p>
          <label>两组主探究合计得分
            <span><input v-model.number="points" type="number" min="0" max="35" step="1" required /> / 35</span>
          </label>
          <label>教师评语（选填）<textarea v-model="comment" rows="3" maxlength="1200"></textarea></label>
          <div class="review-actions">
            <button class="button primary" type="submit" :disabled="busy">确认课程总评</button>
            <button class="text-button" type="button" :disabled="busy" @click="request('course-teacher-read')">刷新评阅材料</button>
          </div>
        </form>
      </section>
    </template>
    <p v-if="error" role="alert">{{error}}</p>
    <a href="#/experiments?view=history">返回实验记录</a>
  </section>
</template>

<style scoped>
.portfolio-review{border:1px solid #c7d9d0;border-radius:12px;background:#fff;padding:20px;color:#203f35}
.review-inquiry{padding:12px 0;border-top:1px solid #dce8e1}
.review-inquiry h2{font-size:20px}.review-inquiry h3{font-size:16px}
.review-inquiry details{border-top:1px solid #e3ece7;padding:9px 0}
.review-text{white-space:pre-wrap;overflow-wrap:anywhere}
.portfolio-review label{display:grid;gap:5px;margin:12px 0}
.portfolio-review input[type=password]{max-width:400px}
.portfolio-review input[type=number]{width:4.5em}
.review-actions{display:flex;align-items:center;flex-wrap:wrap;gap:8px}
.portfolio-review>a{display:inline-block;margin-top:12px}
</style>
