<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { COMPARISONS, currentStandard, routeFor } from '../../services/courseJourney.js'
import { courseCredentials, eligiblePortfolioGrade, foundationPercent, gradeOf, requestGrade, runCredential, syncGrade } from '../../services/courseGrade.js'
import CoursePortfolioReview from './CoursePortfolioReview.vue'

const props = defineProps({ reviewId:String, records:Array, cases:Array, catalog:Object })
const required = COMPARISONS.slice(0,2)
const routeIds = [ 'r1-a', 'r1-b', 'r2', 'r3' ]
const saved = ref(null)
const chosen = reactive({})
const busy = ref(false)
const error = ref('')
const status = ref('')
const shareField = ref(null)
const comparisonUrl = id => '#/experiments?view=compare&case='+encodeURIComponent(id)
const resultUrl = id => '#/experiments?view=results&run='+encodeURIComponent(id)
const reviewUrl = computed(() => saved.value ? location.origin+'/#/experiments?view=history&review='+saved.value.courseId : '')
const eligible = computed(() => props.records.filter(run => eligiblePortfolioGrade(run) && currentStandard(run,props.catalog)))

const inquiries = computed(() => required.map(definition => {
  const options = props.cases.filter(item => item.kind===definition.id)
    .sort((a,b)=>String(b.updatedAt || b.createdAt).localeCompare(String(a.updatedAt || a.createdAt)))
  const viable = options.map(item => {
    const runs = definition.routes.map(route => {
      const candidates = eligible.value.filter(run => run.plan.routeId===route && item.runIds.includes(run.plan.runId))
      const chosenId = item.selected?.[route]
      return chosenId ? candidates.find(run=>run.plan.runId===chosenId) : candidates[0]
    })
    const ids = runs.map(run=>run?.plan.runId)
    const notes = item.notes
    const ready = Boolean(runs.every(Boolean) && notes?.savedAt && notes.conclusion?.trim() &&
      (!notes.reviewRunIds || ids.every((id,index)=>notes.reviewRunIds[index]===id)))
    return { item, runs, ids, ready }
  })
  const selection = viable.find(entry=>entry.item.id===chosen[definition.id]) ||
    viable.find(entry=>entry.ready) || viable[0]
  return { definition, viable, selection }
}))
const activeRuns = computed(() => routeIds.map(route => {
  const inquiry = inquiries.value.find(entry=>entry.definition.routes.includes(route))
  return inquiry.selection?.runs[inquiry.definition.routes.indexOf(route)] ||
    eligible.value.find(run=>run.plan.routeId===route)
}))
const routeScores = computed(() => routeIds.map((route,index) => {
  const submitted = saved.value?.runs.find(run=>run.route===route)
  const run = activeRuns.value[index]
  const score = run ? gradeOf(run.plan.runId).data?.score : null
  return { route, runId:submitted?.runId || run?.plan.runId,
    label:routeFor(route).code+' '+routeFor(route).name,
    base:submitted?.base ?? (score?.max===65 ? score.total : null) }
}))
const courseBase = computed(() => saved.value?.base ?? (routeScores.value.every(route=>route.base!=null)
  ? routeScores.value.reduce((total,route)=>total+route.base,0)/routeIds.length : null))
const readyToSubmit = computed(() => inquiries.value.every(inquiry => inquiry.selection?.ready &&
  inquiry.selection.ids.every(id=>gradeOf(id).data?.score?.max===65)))

watch(activeRuns, runs => {
  if (props.reviewId || saved.value?.final) return
  for (const run of runs) if (run) void syncGrade(run)
}, {immediate:true})

async function restore() {
  if (props.reviewId) return
  busy.value = true
  error.value = ''
  try {
    const credentials = courseCredentials()
    if (credentials) saved.value = await requestGrade({action:'course-read',...credentials})
    if (!saved.value?.final) for (const run of activeRuns.value) if (run) void syncGrade(run)
  } catch (failure) { error.value = failure.message }
  finally { busy.value = false }
}
onMounted(restore)

async function submit() {
  busy.value = true
  error.value = ''
  status.value = ''
  try {
    const credentials = courseCredentials({create:true})
    const materials = Object.fromEntries(inquiries.value.map(({definition,selection})=>[
      definition.id,{conclusion:selection.item.notes.conclusion,
        evidence:(selection.item.notes.evidence || []).filter(key=>selection.ids.some(id=>key.startsWith(id+'/'))),
        runs:Object.fromEntries(selection.runs.map(run=>[run.plan.routeId,runCredential(run.plan.runId)]))},
    ]))
    saved.value = await requestGrade({action:'course-submit',...credentials,inquiries:materials})
    status.value = '已提交课程评阅。'
  } catch (failure) { error.value = failure.message }
  finally { busy.value = false }
}

function copyReviewUrl() {
  shareField.value.select()
  status.value = document.execCommand('copy') ? '已复制教师评阅链接。' : '已选中链接，请复制后交给老师。'
}
</script>

<template>
  <CoursePortfolioReview v-if="reviewId" :course-id="reviewId" />
  <section v-else class="portfolio" aria-labelledby="portfolio-heading">
    <h2 id="portfolio-heading">课程评分</h2>
    <div class="portfolio-scores" aria-live="polite">
      <div><span>课程基础分</span><strong>{{ courseBase==null ? '待完成' : courseBase+' / 65' }}</strong></div>
      <div><span>课程总评</span><strong>{{ saved?.final ? saved.final.total+' / 100' : '待教师评阅' }}</strong></div>
    </div>
    <table class="portfolio-table">
      <thead><tr><th scope="col">标准路线</th><th scope="col">基础分</th></tr></thead>
      <tbody><tr v-for="route in routeScores" :key="route.route">
        <th scope="row"><a v-if="route.runId" :href="resultUrl(route.runId)">{{route.label}}</a><span v-else>{{route.label}}</span></th>
        <td>{{route.base!=null ? foundationPercent(route.base)+' / 100' : route.runId ? '待评分' : '待完成实验'}}</td>
      </tr></tbody>
    </table>
    <template v-if="!saved?.final">
      <div v-for="{definition,viable,selection} in inquiries" :key="definition.id" class="portfolio-inquiry">
        <div>
          <h3>{{ definition.id==='glycosylation' ? 'R1 与 R3 · 槲皮素糖基化比较' : 'R2 与 R4 · 芦丁选择性水解比较' }}</h3>
          <p>{{selection?.ready ? '比较结论已保存' : '待完成两条标准路线并保存比较结论'}}</p>
        </div>
        <label v-if="viable.length>1">选取比较记录
          <select :value="selection?.item.id" @change="chosen[definition.id]=$event.target.value">
            <option v-for="{item,ready} in viable" :key="item.id" :value="item.id">
              {{ new Date(item.createdAt).toLocaleString('zh-CN') }} · {{ ready ? '已保存结论' : '进行中' }}
            </option>
          </select>
        </label>
        <a :href="selection ? comparisonUrl(selection.item.id) : '#/experiments'">{{selection ? '打开比较' : '开始主探究'}}</a>
      </div>
      <div class="portfolio-actions">
        <button type="button" class="button primary" :disabled="busy || !readyToSubmit" @click="submit">
          {{saved ? '更新课程评阅材料' : '提交课程评阅'}}
        </button>
      </div>
    </template>
    <div v-if="saved" class="portfolio-actions">
      <template v-if="!saved.final">
        <label>教师评阅链接<input ref="shareField" :value="reviewUrl" readonly /></label>
        <button type="button" class="button secondary" @click="copyReviewUrl">复制评阅链接</button>
        <a :href="reviewUrl">打开教师评阅</a>
      </template>
      <p v-else-if="saved.final.comment" class="portfolio-comment">{{saved.final.comment}}</p>
    </div>
    <button v-if="!saved?.final && (saved || routeScores.some(route=>route.runId && route.base==null))" type="button"
      class="text-button" :disabled="busy" @click="restore">刷新成绩</button>
    <p v-if="error" role="alert">{{error}}</p>
    <p v-if="status" role="status">{{status}}</p>
  </section>
</template>

<style scoped>
.portfolio{margin:0 0 24px;border:1px solid #c7d9d0;border-radius:12px;background:#fff;padding:20px;color:#203f35}
.portfolio h2{margin:0 0 14px}
.portfolio-scores{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-bottom:16px}
.portfolio-scores>div{display:grid;gap:4px;background:#eaf4ee;border-left:3px solid #287458;border-radius:6px;padding:12px}
.portfolio-scores strong{font-size:clamp(19px,3vw,28px);font-variant-numeric:tabular-nums}
.portfolio-table{width:100%;border-collapse:collapse;table-layout:fixed}
.portfolio-table :is(th,td){text-align:left;border-bottom:1px solid #dce8e1;padding:10px 6px}
.portfolio-table :is(th,td):last-child{width:31%}
.portfolio-inquiry,.portfolio-actions{display:flex;align-items:center;flex-wrap:wrap;gap:8px 16px;margin-top:14px}
.portfolio-inquiry{border-bottom:1px solid #dce8e1;padding-bottom:12px}
.portfolio-inquiry h3,.portfolio-inquiry p{margin:0;font-size:14px}.portfolio-inquiry a{margin-left:auto}
.portfolio-actions label,.portfolio-inquiry label{display:grid;gap:4px;min-width:0}
.portfolio-actions input,.portfolio-inquiry select{min-width:0;width:100%;box-sizing:border-box}
.portfolio-actions label{flex:1 1 260px}.portfolio-comment{white-space:pre-wrap}
</style>
