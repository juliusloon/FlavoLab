<script setup>
import { computed, ref, watch } from 'vue'
import { finalizeGrade, openTeacherGrade } from '../../services/courseGrade.js'

const props = defineProps({ report: Object, studentName: String, className: String })
defineEmits(['identity'])
const paper = ref(null)
const teacherCode = ref('')
const unlocked = ref(false)
const busy = ref(false)
const error = ref('')
const comment = ref('')
const entered = ref({})
const currentRun = computed(() => props.report?.runId)
const fullRubric = computed(() => props.report?.gradingVersion === 'course-100.v3')
const grading = computed(() => props.report?.grading)
const final = computed(() => grading.value?.final)
const assessment = computed(() => (grading.value?.criteria || []).map(criterion => ({
  ...criterion,
  review:grading.value.review.find(item=>item.step===criterion.step),
})))
watch(currentRun, () => {
  teacherCode.value = ''
  unlocked.value = false
  error.value = ''
  comment.value = ''
  entered.value = {}
})
watch(() => grading.value?.revision, () => { entered.value = {} })

async function unlock() {
  const run = currentRun.value
  busy.value = true
  error.value = ''
  try {
    await openTeacherGrade(run,teacherCode.value)
    if (run===currentRun.value) unlocked.value = true
  } catch (failure) {
    if (run===currentRun.value) error.value = failure.message
  } finally { busy.value = false }
}

async function confirm() {
  const run = currentRun.value
  const points = Object.fromEntries(assessment.value.map(item=>[item.step,entered.value[item.step] ?? item.review?.suggested]))
  if (assessment.value.some(item=>!Number.isInteger(points[item.step]) || points[item.step]<0 || points[item.step]>item.max)) {
    error.value = '请填写全部评阅项，并核对每项分值范围。'
    return
  }
  busy.value = true
  error.value = ''
  try {
    await finalizeGrade(run,{teacherCode:teacherCode.value,revision:grading.value.revision,points,comment:comment.value})
  } catch (failure) {
    if (run===currentRun.value) error.value = failure.message
  } finally { busy.value = false }
}

function printReport() {
  if (!paper.value || document.querySelector('body > .nb-print-view')) return
  const output = document.createElement('div')
  output.className = 'nb-print-view'
  const report = paper.value.cloneNode(true)
  report.querySelectorAll('details').forEach(details => { details.open = true })
  report.querySelectorAll('[data-teacher-control]').forEach(control=>control.remove())
  output.append(report)
  document.body.append(output)
  window.addEventListener('afterprint', () => output.remove(), { once: true })
  window.print()
}
</script>

<template>
  <div class="teacher-view">
    <header class="teacher-tools">
      <div><h2>教师阅览</h2><p v-if="report && (!fullRubric || unlocked)">预览本轮实验报告，打印时可另存为 PDF。</p></div>
      <button v-if="report && (!fullRubric || unlocked)" class="button primary" type="button" @click="printReport">打印 / 保存 PDF</button>
    </header>
    <p v-if="!report">请从「实验记录」打开一轮实验，即可在这里查看报告。</p>
    <form v-else-if="fullRubric && !unlocked" class="teacher-identity" @submit.prevent="unlock">
      <label>教师评阅码<input type="password" v-model="teacherCode" maxlength="120" autocomplete="off" required /></label>
      <button type="submit" class="button primary" :disabled="busy">打开评阅稿</button>
      <p v-if="error" role="alert">{{ error }}</p>
    </form>
    <template v-else>
      <div class="teacher-identity">
        <label>姓名（选填）<input :value="studentName" maxlength="60" @input="$emit('identity', 'studentName', $event.target.value)" /></label>
        <label>班级（选填）<input :value="className" maxlength="60" @input="$emit('identity', 'className', $event.target.value)" /></label>
      </div>
      <article ref="paper" class="teacher-paper" aria-label="教师阅览稿">
        <header class="teacher-cover">
          <p class="teacher-kicker">FlavoLab · 教师阅览稿</p>
          <h1>{{ report.title }}</h1><p>{{ report.route }} · {{ report.completed ? '已完成实验' : '实验草稿' }}</p>
          <dl class="teacher-meta">
            <div v-if="studentName"><dt>姓名</dt><dd>{{ studentName }}</dd></div>
            <div v-if="className"><dt>班级</dt><dd>{{ className }}</dd></div>
            <div><dt>实验编号</dt><dd>{{ report.runId }}</dd></div>
            <div v-if="report.finishedAt"><dt>完成记录</dt><dd>{{ report.finishedAt }}</dd></div>
          </dl>
        </header>
        <section v-if="report.score" class="teacher-section">
          <h2>系统基础评分 <span class="teacher-score">{{ report.score.total }} / {{ report.score.max }}</span></h2>
          <p>分值对应本轮可自动核验的项目。</p>
          <table class="teacher-table"><thead><tr><th scope="col">核验项目</th><th scope="col">得分</th><th scope="col">依据</th></tr></thead>
            <tbody><tr v-for="rule in report.score.rules" :key="rule.step"><td>第 {{ rule.step }} 步 · {{ rule.label }}</td><td>{{ rule.points ?? (rule.pass ? rule.max : 0) }} / {{ rule.max }}</td><td>{{ rule.evidence }}</td></tr></tbody></table>
        </section>
        <section v-if="!fullRubric && report.grading?.review?.length" class="teacher-section">
          <h2>AI 复核建议</h2>
          <div v-for="item in report.grading.review" :key="item.step" class="teacher-question">
            <h3>第 {{ item.step }} 步<span v-if="item.suggested!=null"> · 建议 {{ item.suggested }} / {{ item.max }}</span></h3>
            <p class="teacher-answer">{{ item.span }}</p><p class="teacher-locator">{{ item.source }} · {{ item.location }}</p><p>{{ item.reason }}</p>
          </div>
        </section>
        <section class="teacher-section">
          <h2>实验报告</h2>
          <div v-for="section in report.sections" :key="section.title" class="teacher-paragraph"><h3>{{ section.title }}</h3><p>{{ section.text }}</p></div>
          <table class="teacher-table"><caption>本轮方案与样品</caption><thead><tr><th scope="col">样品编号</th><th scope="col">实验组</th></tr></thead>
            <tbody><tr v-for="sample in report.samples" :key="sample.id"><td>{{ sample.id }}</td><td>{{ sample.label }}</td></tr></tbody></table>
        </section>
        <section v-if="report.readings.length" class="teacher-section">
          <h2>检测证据与解释</h2>
          <div v-for="reading in report.readings" :key="reading.key" class="teacher-evidence">
            <h3>{{ reading.sampleId }} · {{ reading.label }} · {{ reading.value }}</h3>
            <p>{{ [reading.time == null ? '' : `${reading.time} min`, reading.method, reading.source].filter(Boolean).join(' · ') }}</p>
            <p v-if="reading.note" class="teacher-answer">{{ reading.note }}</p>
          </div>
          <div v-for="section in report.analysis" :key="section.title" class="teacher-paragraph"><h3>{{ section.title }}</h3><p>{{ section.text }}</p></div>
        </section>
        <section v-if="report.comparison" class="teacher-section"><h2>跨路线比较</h2><p class="teacher-answer">{{ report.comparison }}</p></section>
        <section v-if="report.conclusion" class="teacher-section"><h2>结论与改进</h2><p class="teacher-answer">{{ report.conclusion }}</p></section>
        <section v-if="report.references.length" class="teacher-section">
          <h2>文献与阅读笔记</h2>
          <div v-for="paper in report.references" :key="paper.id" class="teacher-paragraph">
            <h3>{{ paper.title }}</h3><p v-if="paper.text">{{ paper.text }}</p>
            <div v-for="entry in paper.questions" :key="entry.id" class="teacher-question">
              <p><strong>{{ entry.prompt }}</strong></p>
              <p class="teacher-locator">{{ entry.located ? '原文定位' : '推荐定位' }} · {{ entry.location }}</p>
              <p class="teacher-answer">{{ entry.answer }}</p>
            </div>
          </div>
        </section>
        <section v-if="report.operations.length" class="teacher-section"><h2>操作附录</h2><details v-for="group in report.operations" :key="group.label"><summary>{{ group.label }} · {{ group.entries.length }} 条</summary><ol><li v-for="(entry,index) in group.entries" :key="index">{{ entry }}</li></ol></details></section>
        <section v-if="fullRubric && report.score" class="teacher-section teacher-feedback">
          <h2>文字评阅与教师终评</h2>
          <p v-if="final"><strong>正式成绩 {{ final.total }} / 100</strong> · 文字评阅 {{ final.written }} / 35</p>
          <p v-else-if="grading?.written!=null">AI 建议 {{ grading.written }} / 35。可逐项调整后确认。</p>
          <p v-else>可根据报告和已有建议逐项评阅。</p>
          <form @submit.prevent="confirm">
            <table class="teacher-table">
              <thead><tr><th scope="col">评阅项目</th><th scope="col">AI 核对依据</th><th scope="col">教师给分</th></tr></thead>
              <tbody><tr v-for="item in assessment" :key="item.step">
                <th scope="row">{{ item.title }}<p>{{ item.criterion }}</p></th>
                <td v-if="item.review">
                  <strong>{{ item.review.suggested }} / {{ item.max }}</strong>
                  <p v-if="item.review.span" class="teacher-answer">{{ item.review.span }}</p>
                  <p class="teacher-locator">{{ item.review.source }} · {{ item.review.location }}</p>
                  <p>{{ item.review.reason }}</p>
                </td><td v-else>待评阅</td>
                <td v-if="final">{{ final.points[item.step] }} / {{ item.max }}</td>
                <td v-else>
                  <input type="number" min="0" :max="item.max" step="1" :aria-label="item.title+'给分'"
                    :value="entered[item.step] ?? item.review?.suggested ?? ''"
                    @input="entered[item.step]=$event.target.value==='' ? '' : $event.target.valueAsNumber" /> / {{ item.max }}
                </td>
              </tr></tbody>
            </table>
            <p v-if="final?.comment" class="teacher-answer">{{ final.comment }}</p>
            <div v-if="!final" data-teacher-control>
              <label class="book-field">教师评语<textarea v-model="comment" maxlength="1200" rows="3"></textarea></label>
              <p v-if="error" role="alert">{{ error }}</p>
              <button type="submit" class="button primary" :disabled="busy || !assessment.length">确认发布正式成绩</button>
            </div>
          </form>
        </section>
        <section v-else-if="!fullRubric" class="teacher-section teacher-feedback"><h2>教师反馈</h2><p>终评成绩 ____________________</p><p>教师评语</p><div class="teacher-comment"></div></section>
      </article>
    </template>
  </div>
</template>

<style>
.teacher-view {
  max-width: 960px;
  margin: auto;
  padding: 24px 26px 42px;
  color: #193a33;
}

.teacher-tools {
  display: flex;
  gap: 12px;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  padding-right: 34px;
  margin-bottom: 14px;
}

.teacher-tools h2,
.teacher-tools p {
  margin: 0;
}

.teacher-tools p {
  margin-top: 4px;
}

.teacher-identity {
  display: flex;
  gap: 16px;
  flex-wrap: wrap;
  padding: 12px 0 18px;
}

.teacher-identity label {
  display: grid;
  gap: 4px;
}

.teacher-identity input {
  min-width: 0;
  width: 100%;
  box-sizing: border-box;
}

.teacher-paper {
  max-width: 100%;
  padding: clamp(16px, 4vw, 42px);
  border: 1px solid #cbdad4;
  border-radius: 12px;
  background: #fff;
  color: #193a33;
  overflow-wrap: anywhere;
  font: 15px/1.65 var(--font-sans, system-ui, sans-serif);
}

.teacher-cover {
  border-bottom: 2px solid #246e5c;
  padding-bottom: 16px;
}

.teacher-kicker {
  font-size: 12px;
  letter-spacing: 0.04em;
}

.teacher-cover h1 {
  font-size: clamp(21px, 3vw, 32px);
  line-height: 1.3;
  margin: 8px 0;
}

.teacher-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 20px;
  font-size: 13px;
  margin: 0;
}

.teacher-meta div {
  display: flex;
  gap: 8px;
}

.teacher-meta dt {
  font-weight: 650;
}

.teacher-meta dd {
  margin: 0;
}

.teacher-section {
  padding: 14px 0;
  border-bottom: 1px solid #dbe5df;
}

.teacher-section h2 {
  font-size: 20px;
  margin: 0 0 8px;
}

.teacher-section h3 {
  font-size: 15px;
  margin: 0 0 4px;
}

.teacher-section p {
  margin: 4px 0;
}

.teacher-paragraph,
.teacher-evidence {
  margin: 10px 0;
}

.teacher-evidence {
  border-left: 3px solid #8ab8aa;
  padding: 6px 12px;
  background: #f5f8f6;
}

.teacher-paragraph p,
.teacher-answer {
  white-space: pre-wrap;
}

.teacher-score {
  display: inline-block;
  margin-left: 8px;
  font-variant-numeric: tabular-nums;
  color: #16604a;
}

.teacher-question {
  padding: 4px 10px;
  border-left: 2px solid #98b6aa;
  margin: 8px 0;
}

.teacher-locator {
  font-size: 0.88em;
  color: #45665c;
}

.teacher-table {
  width: 100%;
  border-collapse: collapse;
  text-align: left;
  font-size: 14px;
  margin: 10px 0;
}

.teacher-table caption {
  text-align: left;
  font-weight: 650;
}

.teacher-table th,
.teacher-table td {
  padding: 6px 8px;
  border-bottom: 1px solid #dbe5df;
  vertical-align: top;
}

.teacher-table th {
  background: #edf4f1;
}

.teacher-feedback {
  border-bottom: 0;
}

.teacher-comment {
  min-height: 48px;
  border-bottom: 1px solid #9fb9af;
}

.teacher-feedback input[type=number] {
  width: 4em;
}

@media (max-width: 600px) {
  .teacher-view {
    padding: 14px;
  }

  .teacher-paper {
    padding: 12px;
  }

  .teacher-table {
    font-size: 12px;
  }

  .teacher-table th,
  .teacher-table td {
    padding: 4px;
  }

  .teacher-identity label {
    flex: 1 1 100px;
  }
}

@media print {
  body > .nb-print-view:has(.teacher-paper) {
    padding: 0;
  }

  .nb-print-view .teacher-paper {
    border: 0;
    border-radius: 0;
    color: #111;
    padding: 0;
    font-size: 10.5pt;
    line-height: 1.5;
  }

  .nb-print-view .teacher-section {
    padding: 7px 0;
    break-inside: auto;
  }

  .nb-print-view .teacher-evidence {
    break-inside: avoid;
  }

  .nb-print-view .teacher-table thead {
    display: table-header-group;
  }

  .nb-print-view .teacher-feedback {
    break-inside: avoid;
  }
}
</style>
