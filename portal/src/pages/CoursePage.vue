<script setup>
import { computed, onMounted, onBeforeUnmount, ref, watch, watchEffect } from 'vue'
import { routeReference, comparisonReference, REFERENCE_LABEL } from '../services/referenceAnswers.js'
import RouteMap from '../components/course/RouteMap.vue'
import RoutePrinciple from '../components/course/RoutePrinciple.vue'
import CourseLiterature from '../components/course/CourseLiterature.vue'
import CourseGradeSummary from '../components/course/CourseGradeSummary.vue'
import CoursePortfolio from '../components/course/CoursePortfolio.vue'
import GradeWorksheet from '../components/course/GradeWorksheet.vue'
import AiLearningGuide from '../components/course/AiLearningGuide.vue'
import { gradedTask, gradeOf, newGrade, syncGrade, usesWorkflowGrade } from '../services/courseGrade.js'
import { dock } from '../stores/dock.js'
import { retroCourseUrl } from '../services/retroCourse.js'
import { loadCourseCatalog, ROUTES, COMPARISONS, routeFor, records, readRun, writeRun, readJourney, createComparison, comparisonById, updateComparison, attachRun, tasksFor, standardFor, createPlan, validateResult, resultColumns, readingText, readingKey, readingMatches, assetUrl, resultAdvice, compatiblePlan, currentStandard } from '../services/courseJourney.js'

import { downloadNotebookFile, priorArchive } from '../services/courseNotebook.js'

const props = defineProps({ page: { type: Object, required: true } })
const catalog = ref(null), loading = ref(true), error = ref(''), notice = ref(''), revision = ref(0)
const screen = ref('tasks'), routeId = ref('r1-a'), taskId = ref(''), caseId = ref(''), runId = ref(''), analysisTime = ref(false)
const portfolioReviewId = ref('')
const checked = ref([]), manual = ref(''), frame = ref(null), benchStatus = ref('正在载入实验台…'), loaded = ref(false), pending = ref(null)
const notes = ref({ purpose: '', choice: '', reason: '', limit: '', evidence: [] }), compareNotes = ref({ prediction: '', conclusion: '', evidence: [], focus: 'structure' })
const nativeFullscreen = ref(false), hostNavigation = ref(false), principleOpen = ref(false), taskMode = ref('compare')
let timer, disposed = false, pathVersion = 0
function fullscreenChanged() { nativeFullscreen.value = Boolean(document.fullscreenElement) }
async function toggleFullscreen() { try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.body.requestFullscreen() } catch { notice.value = '当前浏览器未允许全屏，实验台仍占满页面；可用浏览器 F11。' } }
function exitBenchFullscreen() {
 if (document.fullscreenElement === document.body) void document.exitFullscreen().catch(() => {})
}
watch(screen, value => {
 document.body.classList.toggle('fg-course-bench', value === 'bench')
 principleOpen.value = false
 if (value !== 'bench') exitBenchFullscreen()
})
const route = computed(() => routeFor(routeId.value) || ROUTES[0])
const allRecords = computed(() => { revision.value; return records() })
const record = computed(() => { revision.value; return runId.value ? readRun(runId.value) : null })
const comparison = computed(() => { revision.value; return caseId.value ? comparisonById(caseId.value) : null })
const definition = computed(() => COMPARISONS.find(c => c.id === comparison.value?.kind))
const taskOptions = computed(() => catalog.value ? tasksFor(catalog.value, routeId.value) : [])
const task = computed(() => taskOptions.value.find(t => t.id === (analysisTime.value ? 'r3-time' : taskId.value)))
const selectedGroups = computed(() => task.value?.groups.filter(g => checked.value.includes(g.id)) || [])
const columns = computed(() => record.value?.result ? resultColumns(record.value.result) : [])
const workspaceRecords = computed(() => comparison.value ? allRecords.value.filter(r => comparison.value.runIds.includes(r.plan.runId)) : [])
const primaryRoutes = ROUTES.filter(r => r.id !== 'r2-extension')
const readyStandard = id => catalog.value && standardFor(catalog.value, id)
const caseRuns = id => workspaceRecords.value.filter(r => r.plan.routeId === id)
const chosenRuns = computed(() => definition.value?.routes.map(id => {
 const done = caseRuns(id).filter(r => currentStandard(r, catalog.value))
 return done.find(r => r.plan.runId === comparison.value?.selected?.[id]) || done[0] || null
}) || [])
const pairComplete = computed(() => chosenRuns.value.length === 2 && chosenRuns.value.every(Boolean))
const timeLabel = t => t == null ? '' : (t >= 720 && t % 60 === 0 ? t / 60 + ' h' : t + ' min') + ' · '
const taskTitle = id => catalog.value?.tasks.find(t => t.id === id)?.title || id
const routeTitle = id => { const r = routeFor(id); return r ? r.code + ' ' + r.name : id }
const resultRows = computed(() => record.value?.result?.samples.flatMap(s => s.readings.filter(r => ['product', 'isoquercitrin', 'quercetin'].includes(r.metric)).map(r => ({ sample: s, ...r }))) || [])
const comparableRows = computed(() => { const rs = resultRows.value; if (rs.length < 2 || new Set(rs.map(r => r.unit)).size !== 1) return []; return rs })
const maximum = computed(() => Math.max(0, ...comparableRows.value.map(r => r.value)))
const doseDelta = computed(() => {
 if (record.value?.plan.taskId !== 'r2-dose') return null
 const ss = record.value.result?.samples || [], a = ss.find(s => s.conditionId === 'dose-120')?.readings.find(r => r.metric === 'product'), b = ss.find(s => s.conditionId === 'dose-240')?.readings.find(r => r.metric === 'product')
 return a && b && a.value > 0 ? ((b.value - a.value) / a.value * 100).toFixed(1) : null
})
const workflowAnalysis = computed(() => !analysisTime.value && usesWorkflowGrade(record.value))
const confirmedGrade = computed(() => gradeOf(runId.value).data?.final)
const loadNotes = () => {
 const r = record.value
 const initial = workflowAnalysis.value ? { reason: '', evidence: [] } : routeReference(r?.plan.routeId, r?.result)
 notes.value = { ...initial, ...(analysisTime.value ? r?.analyses?.time : r?.conclusion) }
}
const selectedReading = computed(() => {
 const key = notes.value.evidence?.[0]
 if (!key) return ''
 for (const sample of record.value?.result?.samples || []) {
  const selected = sample.readings.find(reading => readingKey(sample, reading) === key)
  if (selected) return `${sample.sampleId} · ${selected.label} · ${timeLabel(selected.time)}${readingText(selected)}`
 }
 return ''
})
const comparisonEvidence = computed(() => chosenRuns.value.flatMap(run => run?.result.samples.flatMap(sample =>
 sample.readings.filter(reading => compareNotes.value.evidence.includes(run.plan.runId + '/' + readingKey(sample, reading)))
  .map(reading => `${routeTitle(run.plan.routeId)} · ${sample.sampleId} · ${timeLabel(reading.time)}${reading.label} · ${readingText(reading)}`)) || []).join('\n'))
function url(view, extra = {}) { const carryCase = caseId.value && (!extra.route || !definition.value || definition.value.routes.includes(extra.route)); const p = new URLSearchParams({ view, ...(carryCase ? { case: caseId.value } : {}), ...extra }); return '#/experiments?' + p }
function go(view, extra = {}) { location.hash = url(view, extra) }
function openReport(id) { dock.notebookRunId = id; dock.notebookOpen = true }
const screenTitles = { tasks: '实验任务', prepare: '实验准备', bench: '3D 实验台', results: '结果与分析', compare: '路线比较', history: '实验记录', literature: '文献资料', retro: '逆合成演练' }
watchEffect(() => {
 const r = record.value
 const id = r?.plan.routeId || (screen.value === 'prepare' ? routeId.value : '')
 const routeName = id ? routeTitle(id) : ''
 const stage = { prepare: 2, bench: 3, results: 4 }[screen.value] ?? 0
 dock.course = {
  runId: runId.value, caseId: caseId.value, routeId: id,
  planPreview: screen.value === 'prepare' && task.value ? { common: task.value.common, groups: selectedGroups.value.map(group => group.label) } : null,
  screen: screen.value, stage, title: [screenTitles[screen.value], routeName].filter(Boolean).join(' · '),
  sourceId: catalog.value?.routes.find(item => item.id === id)?.sourceId,
  taskTitle: id && taskId.value ? taskTitle(taskId.value) : '',
  operation: screen.value === 'bench' ? r?.progress?.stage : '',
  prepare: id ? url('prepare', { route: id, ...(r ? { run: r.plan.runId } : {}) }) : null,
  results: r?.result ? url('results', { run: r.plan.runId }) : null,
  hostNavigation: hostNavigation.value, ready: loaded.value,
  openZone: zone => post({ type: 'fgl:zone', zone }),
  saveAndExit: () => {
   if (pending.value) { error.value = '结果尚未保存，请先重试保存。'; return }
   post({ type: 'fgl:save-and-exit' })
  },
 }
})
function safe(action) { error.value = ''; notice.value = ''; try { return action() } catch (e) { error.value = e.message; return null } }
function startComparison(kind) { safe(() => { const c = createComparison(kind); revision.value++; location.hash = '#/experiments?view=compare&case=' + encodeURIComponent(c.id) }) }
function openRoute(id) { go('prepare', { route: id }) }
function useExisting(id) { safe(() => { const r = readyStandard(id); if (!r) throw Error('本路线还没有已完成的标准实验。'); attachRun(caseId.value, r.plan.runId); revision.value++; notice.value = '已加入本次比较，可查看结果或继续另一条路线。' }) }
function openResult(r, extra = {}) { go('results', { run: r.plan.runId, ...extra }) }
function chooseTask() {
 const t = task.value; if (!t) return
 checked.value = t.mode === 'standard' ? [t.groups[0].id] : t.groups.slice(0, Math.min(3, t.groups.length)).map(g => g.id)
 manual.value = checked.value.includes('dose-120') ? 'dose-120' : checked.value[0] || ''
}
watch(checked, () => { if (!checked.value.includes(manual.value)) manual.value = checked.value[0] || '' })
function changeTask() { safe(() => { if (task.value?.mode === 'explore' && (!readyStandard(routeId.value) || (comparison.value && !pairComplete.value))) { taskId.value = taskOptions.value.find(t => t.mode === 'standard').id; chooseTask(); throw Error('先完成本路线标准实验，再从变化步骤开展探究。') } chooseTask() }) }
function start() {
 safe(() => {
  if (task.value?.id === 'r3-time') { const r = readyStandard('r3'); if (!r) throw Error('先完成单酶水解标准实验，取得时间序列。'); openResult(r, { analysis: 'time' }); return }
  const plan = createPlan(catalog.value, taskId.value, checked.value, manual.value, comparison.value)
  const draft = writeRun({ plan, grading: newGrade(plan), createdAt: new Date().toISOString() })
  try { attachRun(caseId.value, plan.runId) } catch (e) { notice.value = '实验已保存，可在实验记录中找到。'; throw e }
  void syncGrade(draft); revision.value++; go('bench', { run: draft.plan.runId })
 })
}
function explore(t) {
 safe(() => { if (comparison.value && !pairComplete.value) throw Error('先完成本次比较的两条标准实验，再深入路线内探究。'); if (!readyStandard(t.route)) throw Error('先完成本路线标准实验。'); if (t.id === 'r3-time') { openResult(readyStandard('r3'), { analysis: 'time' }); return } go('prepare', { route: t.route, task: t.id }) })
}
function saveNotes() { safe(() => {
 if (!record.value?.result) throw Error('完成检测后再保存分析。')
 if (workflowAnalysis.value && confirmedGrade.value) throw Error('本轮评分已确认。')
 if (workflowAnalysis.value && notes.value.reason.trim() && !selectedReading.value) throw Error('先从结果表选一条读数作为依据。')
 const value = { ...notes.value, savedAt: new Date().toISOString() }, r = readRun(runId.value)
 const saved = analysisTime.value
  ? writeRun({ ...r, analyses: { ...r.analyses, time: value } })
  : writeRun({ ...r, conclusion: value })
 if (workflowAnalysis.value) void syncGrade(saved, { refresh: true })
 revision.value++; notice.value = '本次判断已保存于当前浏览器。'
})}
function toggleEvidence(s, r) {
 if (workflowAnalysis.value && confirmedGrade.value) return
 const key = readingKey(s, r), ev = notes.value.evidence
 notes.value.evidence = ev.includes(key) ? ev.filter(x => x !== key) : workflowAnalysis.value ? [key] : [...ev, key]
}
function toggleCompareEvidence(r, s, reading) {
 const key = r.plan.runId + '/' + readingKey(s, reading), ev = compareNotes.value.evidence || []
 compareNotes.value.evidence = ev.includes(key) ? ev.filter(x => x !== key) : [...ev, key]
}
function saveComparison() { safe(() => {
 if (!pairComplete.value) throw Error('先完成本次比较所需的两条标准实验。')
 if (!compareNotes.value.conclusion.trim()) throw Error('请先写下本组比较结论。')
 const reviewRunIds = chosenRuns.value.map(run => run.plan.runId)
 const evidence = compareNotes.value.evidence.filter(key => reviewRunIds.some(id => key.startsWith(id + '/')))
 updateComparison(caseId.value, { notes: { ...compareNotes.value, evidence, reviewRunIds, savedAt: new Date().toISOString() } })
 revision.value++; notice.value = '路线比较已保存；你可以继续深入感兴趣的路线。'
})}
function selectComparisonRun(id, event) {
 safe(() => { updateComparison(caseId.value, { selected: { ...comparison.value.selected, [id]: event.target.value } }); revision.value++ })
}
function exportRecord() {
 safe(() => {
  const data = screen.value === 'compare' ? { task: comparison.value, experiments: workspaceRecords.value } : record.value
  downloadNotebookFile('FlavoLab-' + (caseId.value || runId.value || 'records') + '.json', JSON.stringify(data, null, 2), 'application/json')
 })
}
function exportPriorArchive() {
 safe(() => { const archive = priorArchive(); if (archive) downloadNotebookFile('FlavoLab-此前学习存档.json', archive, 'application/json') })
}
function retrySave() { if (pending.value) acceptResult(pending.value) }
function post(data) { frame.value?.contentWindow?.postMessage({ source: 'fgl-host', version: 3, runId: runId.value, ...data }, location.origin) }
function sendBenchLayout() {
 const bounds = frame.value?.getBoundingClientRect()
 const toolbar = document.querySelector('.course-bench-top')?.getBoundingClientRect()
 const rail = document.querySelector('.course-progress')?.getBoundingClientRect()
 const footer = document.querySelector('.fg-site-controls')?.getBoundingClientRect()
 if (!bounds?.height || !toolbar || !rail || !footer) return
 const gap = 12
 post({ type: 'fgl:layout', insets: {
  top: Math.ceil(toolbar.bottom - bounds.top + gap),
  bottom: Math.ceil(bounds.bottom - footer.top + gap),
  left: matchMedia('(max-width: 760px)').matches ? gap : Math.ceil(rail.right - bounds.left + gap),
 } })
}
watch(frame, (node, previous, onCleanup) => {
 if (!node) return
 const observer = new ResizeObserver(sendBenchLayout)
 observer.observe(node)
 document.querySelectorAll('.course-bench-top,.course-progress,.fg-site-controls').forEach(el => observer.observe(el))
 onCleanup(() => observer.disconnect())
}, { flush: 'post' })
function acceptResult(data) {
 pending.value = data
 safe(() => {
  const saved = readRun(runId.value); validateResult(saved.plan, data, catalog.value)
  const completed = writeRun({ ...saved, result: data, completedAt: new Date().toISOString() })
  void syncGrade(completed)
  post({ type: 'fgl:saved', completionId: data.completionId })
  pending.value = null; revision.value++; go('results', { run: runId.value })
 })
}
function message(event) {
 const d = event.data
 if (screen.value !== 'bench' || event.origin !== location.origin || event.source !== frame.value?.contentWindow || d?.source !== 'fgl-lab3d' || d.version !== 3 || d.runId !== runId.value) return
 if (d.type === 'fgl:ready') {
  clearTimeout(timer)
  hostNavigation.value = d.hostNavigation === true
  if (d.catalogVersion !== catalog.value?.catalogVersion || !compatiblePlan(catalog.value, record.value?.plan) || !d.routes?.includes(record.value?.plan.routeId)) { error.value = '实验台与方案版本不一致。请返回实验准备重新确认。'; return }
  sendBenchLayout()
  post({ ...record.value.plan, type: 'fgl:load-run' })
 } else if (d.type === 'fgl:run-loaded') {
  loaded.value = true; benchStatus.value = '方案已载入，请按实验台提示操作。'
 } else if (d.type === 'fgl:progress') {
  benchStatus.value = d.saved ? '已保存 · ' + (d.stage || '实验进行中') : '实验进度尚未保存，请保留页面。'
  safe(() => { const r = readRun(runId.value); if (r && !r.result) { writeRun({ ...r, progress: { revision: d.revision, stage: d.stage, saved: d.saved, finishedGroups: d.finishedGroups, totalGroups: d.totalGroups } }); revision.value++ } })
 } else if (d.type === 'fgl:complete') acceptResult(d)
 else if (d.type === 'fgl:error') { clearTimeout(timer); error.value = d.message || '实验台未能加载，请保留记录后重试。' }
 else if (d.type === 'fgl:exit') { if (pending.value) { error.value = '结果尚未保存，请重试保存后返回。'; return } go('prepare', { route: record.value.plan.routeId, run: runId.value }) }
 else if (d.type === 'fgl:exit-blocked') { error.value = '当前操作尚未保存，请重试保存并返回。' }
}
function frameLoaded() { if (loaded.value) return; post({ type: 'fgl:request-ready' }); clearTimeout(timer); timer = setTimeout(() => { if (!loaded.value) error.value = '实验台加载时间较长。可重新载入，已保存的样品状态会继续保留。' }, 20000) }
function reloadBench() { if (!frame.value) return; loaded.value = false; error.value = ''; frame.value.src = frame.value.src }
async function loadPage() {
 const current = ++pathVersion; clearTimeout(timer); error.value = ''; notice.value = ''; pending.value = null; loaded.value = false
 const p = new URLSearchParams(props.page.path.split('?')[1] || '')
 const nextScreen = Object.hasOwn(screenTitles, p.get('view')) ? p.get('view') : 'tasks'
 document.title = 'FlavoLab · ' + screenTitles[nextScreen]
 try {
  if (!catalog.value) { loading.value = true; const data = await loadCourseCatalog(); if (disposed || current !== pathVersion) return; catalog.value = data }
  if (nextScreen !== 'bench' || runId.value !== (p.get('run') || '')) hostNavigation.value = false
  screen.value = nextScreen
  portfolioReviewId.value = nextScreen === 'history' ? p.get('review') || '' : ''
  if (nextScreen === 'bench') benchStatus.value = '正在载入实验台…'
  routeId.value = routeFor(p.get('route')) ? p.get('route') : 'r1-a'; caseId.value = p.get('case') || ''; runId.value = p.get('run') || ''; analysisTime.value = p.get('analysis') === 'time'
  revision.value++
  if (caseId.value && !comparison.value) throw Error('找不到本次比较任务。请返回任务页，原实验记录仍保留。')
  if (['bench', 'results'].includes(screen.value) && !record.value) throw Error('找不到这次实验。请从实验记录继续。')
  if (record.value) { routeId.value = record.value.plan.routeId; taskId.value = record.value.plan.taskId; if (record.value.plan.context?.inquiryId && !caseId.value) { caseId.value = comparisonById(record.value.plan.context.inquiryId) ? record.value.plan.context.inquiryId : '' }
   if (screen.value === 'bench' && record.value.result) { go('results', { run: runId.value }); return }
   if (screen.value === 'bench' && !compatiblePlan(catalog.value, record.value.plan)) throw Error('这是旧版本实验记录，仍可查看已有结果；新实验请使用当前任务。')
  } else taskId.value = taskOptions.value.some(t => t.id === p.get('task')) ? p.get('task') : taskOptions.value.find(t => t.mode === 'standard')?.id || ''
  if (!record.value && task.value?.mode === 'explore' && (!readyStandard(routeId.value) || (comparison.value && !pairComplete.value))) {
   taskId.value = taskOptions.value.find(t => t.mode === 'standard')?.id || ''
   notice.value = comparison.value ? '先完成本次比较的两条标准实验，再深入路线内探究。' : '先完成本路线标准实验，再从变化步骤开展探究。'
  }
  chooseTask(); loadNotes()
  compareNotes.value = { ...comparisonReference(comparison.value?.kind), ...comparison.value?.notes }
 } catch (e) { if (current === pathVersion) error.value = e.message } finally { if (current === pathVersion) loading.value = false }
}
watch(() => props.page.path, loadPage, { immediate: true })
watch([screen, record], ([view, run]) => { if (view === 'results' && run?.result) void syncGrade(run) })
onMounted(() => { window.addEventListener('message', message); document.addEventListener('fullscreenchange', fullscreenChanged) })
onBeforeUnmount(() => { disposed = true; dock.course = null; exitBenchFullscreen(); clearTimeout(timer); window.removeEventListener('message', message); document.removeEventListener('fullscreenchange', fullscreenChanged); document.body.classList.remove('fg-course-bench') })
</script>

<template>
 <div class="course-journey" :class="{'course-journey-bench':screen==='bench','course-journey-retro':screen==='retro'}">
  <p v-if="loading" role="status">正在准备实验内容…</p>
  <div v-if="error" class="course-message error" role="alert">{{ error }} <a :href="url('tasks')">返回任务页</a><button v-if="screen==='bench'&&frame" class="button secondary" @click="reloadBench">重新载入实验台</button><button v-if="pending" class="button primary" @click="retrySave">重试保存结果</button></div>
  <p v-if="notice" class="course-message" role="status">{{ notice }}</p>
  <template v-if="catalog">
   <section v-if="screen==='retro'" class="course-retro">
    <iframe class="course-retro-frame" :src="retroCourseUrl()" title="FlavoRetro 逆合成工作台"></iframe>
   </section>
   <section v-else-if="screen==='tasks'" class="course-body">
    <header class="course-heading course-task-heading"><p>制备方法与实验任务</p><h1>选择本次实验任务</h1><p>我们用五篇文献的实验依据，把逆合成候选做成四条主路线与一项工程菌拓展。你可以沿一条路线完成制备与检测，也可以围绕一个问题比较两条路线。</p></header>
    <div class="course-task-toolbar"><div class="task-mode" role="group" aria-label="学习方式"><button :aria-pressed="taskMode==='compare'" @click="taskMode='compare'">跨路线比较</button><button :aria-pressed="taskMode==='standard'" @click="taskMode='standard'">先做一条标准实验</button></div><a class="text-button" :href="url('retro')">逆合成演练 · FlavoRetro →</a></div>
    <template v-if="taskMode==='compare'"><div class="course-pair-grid course-comparison-options"><article v-for="(c,i) in COMPARISONS.slice(0,2)" :key="c.id"><span class="comparison-index">必做主探究 {{i+1}}</span><h2>{{i===0?'从槲皮素出发，怎样加上目标糖基？':'从芦丁出发，怎样保留目标糖苷？'}}</h2><p>{{c.routes.map(routeTitle).join('　与　')}}</p><p class="course-muted">{{c.focus}}</p><button class="button primary" @click="startComparison(c.id)">开始这项比较</button></article></div></template>
    <p v-else class="course-muted">点击下方路线名称进入标准实验，先熟悉它的制备与检测过程。</p>
    <RouteMap @select="openRoute" />
    <details class="course-knowledge"><summary>查看原料与目标的结构关系</summary><p>槲皮素需要引入葡萄糖基；芦丁需要去除末端鼠李糖基，同时保留目标葡萄糖苷。图中的箭头表示制备目标，实际结果由实验与检测判断。</p><a href="#/intro/1">返回分子结构与原理引导 →</a></details>
    <section v-if="readJourney().tasks.length" class="course-card"><h2>继续已建立的比较</h2><p v-for="c in readJourney().tasks.slice(0,6)" :key="c.id"><a :href="'#/experiments?view=compare&case='+c.id">{{COMPARISONS.find(d=>d.id===c.kind)?.title}}</a><small>　{{new Date(c.createdAt).toLocaleDateString()}}</small></p></section>
   </section>

   <section v-else-if="screen==='prepare'" class="course-body">
    <header class="course-heading"><p>{{definition?.title||'本路线实验'}}</p><h1>{{route.code}} {{route.name}}</h1><p>{{route.principle}}</p></header>
    <section v-if="record&&!record.result" class="course-card"><h2>继续这次实验</h2><p>任务：{{taskTitle(record.plan.taskId)}}。已选 {{record.plan.groups.length}} 组，配方和样品编号保持不变。</p><p>{{record.progress?.stage||'实验台将读取已保存的进度。'}}</p><button class="button primary" @click="go('bench',{run:runId})">继续实验</button><a class="text-button" :href="url('prepare',{route:routeId})">另开一次实验</a></section>
    <template v-else>
     <label class="course-field">本次任务<select v-model="taskId" @change="changeTask"><option v-for="t in taskOptions" :key="t.id" :value="t.id" :disabled="t.mode==='explore'&&(!readyStandard(routeId)||(comparison&&!pairComplete))">{{t.mode==='standard'?'标准实验':'探究'}} · {{t.title}}</option></select></label>
     <section v-if="task" class="course-card"><h2>{{task.mode==='standard'?'本次实验':'本次探究'}}</h2><p>{{task.mode==='standard'?task.common:task.teaching?.purpose}}</p><template v-if="task.mode==='explore'"><p><strong>改变：</strong>{{task.teaching?.change}}</p><p><strong>保持：</strong>{{task.teaching?.same}}</p><p><strong>从这里开始：</strong>{{task.teaching?.operation}}</p></template><details><summary>查看反应原理与起始物</summary><RoutePrinciple :route-id="routeId" /></details></section>
     <section v-if="task?.mode==='standard'" class="course-card"><h2>实验内容</h2><p>{{task.groups[0].label}}</p><p>按本任务的配方完成加样、反应、样品处理和检测。详细试剂与用量在实验台逐步显示。</p><p>条件和取样安排随本任务载入，进入后无需再次选路线。</p></section>
     <section v-else-if="task?.id==='r3-time'" class="course-card"><h2>利用已取得的时间序列</h2><p>直接比较标准实验的 60 与 240 min 结果，判断延长反应带来的产物增量，无需重复配样。</p></section>
     <fieldset v-else-if="task"><legend>选择本次实验组</legend><label v-for="g in task.groups" :key="g.id" class="course-check"><input type="checkbox" v-model="checked" :value="g.id">{{g.label}}</label><label v-if="selectedGroups.length" class="course-field">手动操作哪一组<select v-model="manual"><option v-for="g in selectedGroups" :key="g.id" :value="g.id">{{g.label}}</option></select></label><p>选中样品全部进入实验台。共同操作简短连续展示；差异加样手动一组，其余组按各自配方完成。</p></fieldset>
     <GradeWorksheet v-if="gradedTask(routeId,task?.id)" :route="routeId" :source-id="catalog.routes.find(item=>item.id===routeId)?.sourceId" />
     <div class="course-actions"><button class="button primary" :disabled="!selectedGroups.length" @click="start">{{task?.id==='r3-time'?'分析已有时间序列':'进入 3D 实验台'}}</button><a v-if="caseId" :href="url('compare')">返回本次比较</a></div>
     <p class="course-muted">实验记录保存在当前浏览器，可在结果页导出。原始文献资料继续保留。</p>
    </template>
   </section>

   <section v-else-if="screen==='bench'&&record" class="course-bench">
    <div class="course-bench-top"><div><strong>{{routeTitle(record.plan.routeId)}}</strong><span class="bench-task-name">{{taskTitle(record.plan.taskId)}}</span><p role="status">{{benchStatus}}</p></div><div class="bench-tools"><button class="text-button" :aria-expanded="principleOpen" @click="principleOpen=!principleOpen">实验原理</button><button class="text-button" @click="toggleFullscreen">{{nativeFullscreen?'退出全屏':'全屏'}}</button></div></div>
    <iframe :key="runId" ref="frame" :src="'/lab3d/index.html?embed=1&protocol=3&shell=portal&layout=overlay&session='+encodeURIComponent(runId)+(record.grading?'&completion=score':'')" @load="frameLoaded" title="当前任务的三维实验台" allow="fullscreen"></iframe>
    <aside v-if="principleOpen" class="bench-principle"><button class="text-button" @click="principleOpen=false" aria-label="关闭实验原理">关闭 ×</button><RoutePrinciple :route-id="routeId" /><p>关闭后继续当前样品与步骤。</p></aside>
   </section>

   <section v-else-if="screen==='results'&&record" class="course-body">
    <header class="course-heading" :class="{'course-result-heading':record.result&&record.grading}">
      <div class="course-result-title">
        <p>{{routeTitle(record.plan.routeId)}} · {{analysisTime?'反应时间分析':taskTitle(record.plan.taskId)}}</p>
        <h1>实验结果与分析</h1>
      </div>
      <CourseGradeSummary v-if="record.result&&record.grading" :key="record.plan.runId" :record="record" />
      <p class="course-result-context">本次条件与样品自动带入。以下读数为所选条件对应的文献参照与注明的换算值；本次未采集原始色谱或积分。</p>
    </header>
    <template v-if="record.result">
     <p v-if="record.plan.routeId==='r1-a'&&!currentStandard(record,catalog)" class="course-message">这是较早操作流程的记录，原结果与分析仍保留；新增的逐项加样、去乙酰和氢解操作尚未计入本记录。<a :href="url('prepare',{route:'r1-a'})">另开一次新版化学实验</a></p>
     <details class="course-card"><summary>查看本次方案与样品</summary><p>{{taskTitle(record.plan.taskId)}} · {{record.plan.mode==='standard'?'标准实验':'探究实验'}}</p><ul><li v-for="s in record.result.samples" :key="s.sampleId">{{s.sampleId}} · {{s.label}} · {{s.sampleId===record.plan.representativeSampleId?'手动组':'同批处理组'}}</li></ul></details>
     <div class="course-table-wrap"><table class="course-table"><caption>所选文献组的参照结果 · 点击读数可加入判断依据</caption><thead><tr><th>样品</th><th v-for="c in columns" :key="c.key">{{timeLabel(c.time)}}{{c.label}}（{{c.unit}}）</th></tr></thead><tbody><tr v-for="s in record.result.samples" :key="s.sampleId"><th>{{s.sampleId}} · {{s.label}}</th><td v-for="c in columns" :key="c.key"><template v-for="r in s.readings.filter(r=>readingMatches(r,c))" :key="r.metric"><button class="course-reading" :aria-pressed="notes.evidence.includes(readingKey(s,r))" @click="toggleEvidence(s,r)">{{readingText(r)}}</button></template><span v-if="!s.readings.some(r=>readingMatches(r,c))">未提供</span></td></tr></tbody></table></div>
     <section v-if="comparableRows.length&&maximum>0" class="course-card"><h2>本次产物读数</h2><div v-for="(r,i) in comparableRows" :key="i" class="course-bar"><span>{{r.sample.sampleId}} · {{timeLabel(r.time)}}{{r.label}}</span><meter min="0" :max="maximum" :value="r.value">{{r.value}}</meter><span>{{readingText(r)}}</span></div></section>
     <section v-if="record.result.samples.some(s=>s.identity)" class="course-card"><h2>结构判断</h2><p v-for="s in record.result.samples" :key="s.sampleId">{{s.sampleId}}：{{s.identity}}<span v-if="s.prediction">；你的预测：{{s.prediction}}</span></p><p>结合异头氢、偶合常数和其他核磁证据判断糖苷结构；质谱不能单独确定连接位置。</p><p v-if="record.plan.taskId==='r1-a-map-standard'">连接位置的依据：原文糖基化中间体的 H-1″（δ 5.77）与 C-3（δ 136.29）存在 HMBC 相关；终产物的异头氢为 δ 5.23、J = 7.7 Hz。中间体与终产物是不同阶段的样品，不能把两套信号合成一张实测谱。</p></section>
     <section class="course-card"><h2>这些结果支持什么判断？</h2><details><summary>回看本路线原理</summary><RoutePrinciple :route-id="routeId" /></details><p>{{resultAdvice(analysisTime?'r3-time':record.plan.taskId)}}</p><p v-if="doseDelta">120 → 240 mU/mL：酶用量增加 100%，产物浓度增加约 {{doseDelta}}%。没有成本及误差资料时，不直接判断经济最优或差异显著。</p><p v-if="['r3-standard','r3-time'].includes(record.plan.taskId)">91.25%和99.35%由文献产物浓度除以初始芦丁20 mM换算，不是分离收率。</p><p v-if="routeId==='r3'">没有槲皮素的对应定量读数，不将缺失数据写成“副产物为零”。</p>
      <template v-if="workflowAnalysis">
       <p v-if="selectedReading">本段引用 {{selectedReading}}</p>
       <p v-else>从上方结果表选一条读数。</p>
       <label class="course-field">结果判断与调整
        <textarea v-model="notes.reason" rows="4" maxlength="900" :readonly="Boolean(confirmedGrade)" placeholder="写明你选的读数、它支持的判断和适用条件，再写下一次准备怎么验证。"></textarea>
       </label>
       <AiLearningGuide :key="runId" :draft="notes.reason" prompt="根据一条读数解释结果并提出调整" :stage="4"
         reference="先选一条与问题有关的读数，写清它支持哪一个判断，再说明下次准备改变什么、用什么证据来检验。"
         :evidence="selectedReading" />
       <button v-if="!confirmedGrade" class="button primary" @click="saveNotes">保存本次判断</button>
      </template>
      <template v-else>
      <label class="course-field">我更关注<select v-model="notes.purpose"><option value="">请选择比较重点</option><option value="identity">目标结构与选择性</option><option value="product">目标产物的获得</option><option v-if="routeId==='r2'" value="input">酶投入与产物增量</option><option v-if="routeId==='r3'" value="time">产物增量与反应时间</option><option v-if="routeId==='r2-extension'" value="residual">产物与剩余底物</option><option v-if="routeId==='r1-b'" value="further">目标糖苷保留与进一步水解</option></select></label>
      <p>{{REFERENCE_LABEL}}</p><label class="course-field">我推荐的条件或处理方式<input v-model="notes.choice" placeholder="结合本次已做的条件作出选择"></label>
      <label class="course-field">哪些证据支持？<textarea v-model="notes.reason" placeholder="已选读数可作为依据；说明增加、减少或结构判断意味着什么。"></textarea></label><p>已选择 {{notes.evidence.length}} 项读数作为依据。</p>
      <AiLearningGuide :key="runId" :draft="notes.reason" prompt="说明现有证据支持的判断" :stage="4"
        reference="引用具体样品和指标，说明读数对应的是产物变化、结构判断，还是其他问题。" :evidence="selectedReading" />
      <label class="course-field">这些结果尚不能说明什么？（选填）<textarea v-model="notes.limit" placeholder="例如其他配方、不同规模、成本或缺少的检测。"></textarea></label>
      <AiLearningGuide :key="runId+'-limit'" :draft="notes.limit" prompt="说明本轮结果的适用范围" :stage="4"
        reference="先列出本轮实际比较的条件，再找一项变化未被本轮检测覆盖的条件或指标。"
        :evidence="selectedReading" />
      <button class="button primary" @click="saveNotes">保存本次判断</button>
      </template>
     </section>
     <details class="course-card"><summary>查看数据出处、操作记录和参考图</summary><p>参考图来自文献，不是系统生成的本次原始色谱。不同取样时间或样品的图只作为相应参考。</p><ul><li v-for="(r,i) in record.result.samples.flatMap(s=>s.readings)" :key="i">{{r.label}}：{{r.source}} · {{r.precision==='read-from-figure'?'图中估读':'报告值或注明的换算值'}}</li></ul><figure v-for="(f,i) in record.result.figures||[]" :key="i"><img v-if="assetUrl(f.asset)" :src="assetUrl(f.asset)" :alt="f.title" loading="lazy"><figcaption>{{f.title}} · 文献参考图</figcaption></figure><details><summary>操作过程</summary><div v-for="b in record.result.batches||[]" :key="b.id"><h3>{{b.id}}</h3><p v-for="(l,i) in b.log||[]" :key="i">{{l.text}}</p></div></details><details v-if="record.result.samplePreparation?.length"><summary>分离与样品制备记录</summary><div v-for="b in record.result.samplePreparation" :key="b.batchId"><p v-for="e in b.entries" :key="e.operation">{{e.materials.join('；')}}</p></div></details></details>
     <div class="course-actions"><a v-if="caseId" class="button primary" :href="url('compare')">返回本次路线比较</a><button class="button secondary" @click="exportRecord">导出本次记录</button><a :href="url('prepare',{route:routeId})">另做一次本路线实验</a></div>
     <section v-if="taskOptions.some(t=>t.mode==='explore')||routeId==='r2'" class="course-card"><h2>继续深入本路线（选做）</h2><p>{{comparison&&!pairComplete?'先完成当前任务中的另一条标准实验并进行比较，再深入感兴趣的路线。':'从与标准实验不同的操作开始；已有结果能够回答的内容直接分析。'}}</p><button v-for="t in taskOptions.filter(t=>t.mode==='explore')" :key="t.id" class="button secondary" :disabled="Boolean(comparison&&!pairComplete)" @click="explore(t)">{{t.title}}</button><template v-if="routeId==='r2'"><a class="button secondary" :href="url('prepare',{route:'r2-extension'})">了解工程菌转化</a></template></section>
    </template><template v-else><p>完成检测后，本次结果会显示在这里。</p><a class="button primary" :href="url('bench',{run:runId})">继续实验</a></template>
   </section>

   <section v-else-if="screen==='compare'&&comparison&&definition" class="course-body">
    <header class="course-heading"><p>本次跨路线任务</p><h1>{{definition.title}}</h1><p>{{definition.focus}}</p></header>
    <details class="course-card" :open="!workspaceRecords.length"><summary>记录实验前的初步判断（选填）</summary><p>{{REFERENCE_LABEL}}</p><p>先提出准备观察的差别，实验后可以修改判断，不要求预先知道实际产率或选择性。</p><textarea v-model="compareNotes.prediction" aria-label="初步判断" placeholder="我准备观察……，需要哪些结构或定量证据……"></textarea>
      <AiLearningGuide :key="caseId" :draft="compareNotes.prediction" prompt="提出本轮两条路线的比较问题"
        reference="先选一个想比较的路线差异，再说要观察哪类操作或证据。可在结果出来后修订。"
        :evidence="definition.title" />
      <button class="button secondary" @click="safe(()=>{updateComparison(caseId,{notes:{...compareNotes}});notice='初步判断已保存。';revision++})">保存初步判断</button></details>
    <div class="course-pair-grid"><article v-for="(id,index) in definition.routes" :key="id" class="course-card"><h2>{{routeTitle(id)}}</h2><p>{{routeFor(id).principle}}</p><details><summary>查看结构变化与判断依据</summary><RoutePrinciple :route-id="id" /></details><template v-if="chosenRuns[index]"><p class="course-complete">已完成标准实验</p><a class="button secondary" :href="url('results',{run:chosenRuns[index].plan.runId})">查看实验结果</a><label v-if="caseRuns(id).filter(r=>currentStandard(r,catalog)).length>1" class="course-field">用于比较的实验<select :value="chosenRuns[index].plan.runId" @change="selectComparisonRun(id,$event)"><option v-for="r in caseRuns(id).filter(r=>currentStandard(r,catalog))" :key="r.plan.runId" :value="r.plan.runId">{{new Date(r.updatedAt).toLocaleString()}}</option></select></label></template><template v-else><p>完成本路线的标准实验，取得对应证据。</p><a v-if="caseRuns(id).some(r=>!r.result)" class="button primary" :href="url('bench',{run:caseRuns(id).find(r=>!r.result).plan.runId})">继续本次实验</a><a v-else class="button primary" :href="url('prepare',{route:id})">准备本路线实验</a><button v-if="readyStandard(id)" class="button secondary" @click="useExisting(id)">采用已完成的标准实验</button></template></article></div>
    <template v-if="pairComplete">
     <div class="course-message">两条路线来自各自文献体系。保留原配方、时间与计量口径，比较已取得的证据；不能把不同指标直接换算成统一效率排名。</div>
     <div class="course-pair-grid"><section v-for="r in chosenRuns" :key="r.plan.runId" class="course-card"><h2>{{routeTitle(r.plan.routeId)}}</h2><p>{{catalog.tasks.find(t=>t.id===r.plan.taskId)?.common}}</p><article v-for="s in r.result.samples" :key="s.sampleId"><h3>{{s.sampleId}} · {{s.label}}</h3><p v-if="s.identity">{{s.identity}}</p><div class="course-evidence-list"><button v-for="(reading,i) in s.readings" :key="i" class="course-reading" :aria-pressed="compareNotes.evidence.includes(r.plan.runId+'/'+readingKey(s,reading))" @click="toggleCompareEvidence(r,s,reading)">{{timeLabel(reading.time)}}{{reading.label}}：{{readingText(reading)}}</button></div></article><p v-if="r.plan.routeId==='r1-a'">单步分离收率的起算原料不同，不能直接与酶反应终点浓度排序。</p><a :href="url('results',{run:r.plan.runId})">查看完整记录与图谱依据</a></section></div>
     <section class="course-card"><h2>根据证据推荐制备方案</h2><p>{{REFERENCE_LABEL}}</p><label class="course-field">本次比较重点<select v-model="compareNotes.focus"><option value="structure">目标结构与选择性</option><option value="operations">制备与分离操作</option><option value="products">产物、副产物与反应时间</option></select></label><p>哪些结果支持推荐？两条实验还有哪些条件不同？结论适用于什么范围？</p><p>已选 {{compareNotes.evidence.length}} 项证据。</p><textarea v-model="compareNotes.conclusion" aria-label="路线比较结论" placeholder="在……目的和已有条件下，我更倾向……；依据是……；仍需了解……"></textarea>
      <AiLearningGuide :key="caseId" :draft="compareNotes.conclusion" prompt="根据两条路线已选证据写出比较结论" :stage="4"
        reference="对照实验目的、指标、单位和时点。证据口径一致时再比较读数，也可以根据操作差异说明各自的适用条件。"
        :evidence="comparisonEvidence" />
      <button class="button primary" @click="saveComparison">保存路线比较</button><button class="button secondary" @click="exportRecord">导出比较记录</button>
      <a v-if="comparison.notes?.savedAt" class="text-button" href="#/experiments?view=history">查看课程评分</a></section>
     <section class="course-card"><h2>按兴趣继续探究（选做）</h2><p>不必重复全部标准流程。选择下列任务后，从变化前的必要加样或现有时间序列开始。</p><template v-for="id in definition.routes" :key="id"><button v-for="t in tasksFor(catalog,id).filter(t=>t.mode==='explore')" :key="t.id" class="button secondary" :disabled="Boolean(comparison&&!pairComplete)" @click="explore(t)">{{routeFor(id).code}} · {{t.title}}</button></template></section>
    </template><p v-else class="course-muted">完成这两条路线后，比较区会自动显示对应结果，无需完成其他路线。</p>
    <section v-if="workspaceRecords.some(r=>r.plan.mode==='explore')" class="course-card"><h2>本任务中的深入探究</h2><p v-for="r in workspaceRecords.filter(r=>r.plan.mode==='explore')" :key="r.plan.runId"><a :href="url(r.result?'results':'bench',{run:r.plan.runId})">{{routeTitle(r.plan.routeId)}} · {{taskTitle(r.plan.taskId)}} · {{r.result?'查看结果':'继续操作'}}</a></p></section>
   </section>

   <section v-else-if="screen==='literature'" class="course-body">
    <header class="course-heading"><h1>文献与方法资料</h1><p>按当前路线编号查看方法依据。文献参考图与本次虚拟样品结果分别说明。</p></header>
    <CourseLiterature :routes="catalog.routes" :prepare-url="id => url('prepare',{route:id})" />
   </section>

   <section v-else-if="screen==='history'" class="course-body">
    <header class="course-heading"><h1>{{portfolioReviewId?'课程教师评阅':'实验记录'}}</h1></header>
    <CoursePortfolio :key="portfolioReviewId" :review-id="portfolioReviewId" :records="allRecords" :cases="readJourney().tasks" :catalog="catalog" />
    <template v-if="!portfolioReviewId">
     <h2>单轮实验记录</h2>
     <p v-if="!allRecords.length">还没有实验记录。<a :href="url('tasks')">选择实验任务</a></p><article v-for="r in allRecords" :key="r.plan.runId" class="course-card"><h2>{{routeTitle(r.plan.routeId)}} · {{taskTitle(r.plan.taskId)}}</h2><p>{{r.plan.mode==='standard'?'标准实验':'探究'}} · {{r.plan.groups.length}} 组 · {{r.result?'已完成检测':r.progress?.stage||'已建立方案'}}</p><a class="button secondary" :href="'#/experiments?view='+(r.result?'results':'bench')+'&run='+encodeURIComponent(r.plan.runId)">{{r.result?'查看结果与分析':'继续实验'}}</a> <button type="button" class="button secondary" @click="openReport(r.plan.runId)">打开本轮报告</button></article><button v-if="priorArchive()" type="button" class="button secondary" @click="exportPriorArchive">导出此前笔记与报告</button>
    </template>
   </section>
  </template>
 </div>
</template>

<style scoped>
.course-journey.course-journey-retro { height: 100%; max-width: none; position: relative }
.course-journey-retro .course-retro { position: absolute; inset: 0 0 calc(-1 * var(--course-tools-space)) 0; max-width: none }
.course-retro-frame { display: block; width: 100%; height: 100%; border: 0; background: #f8faf7 }
@media (max-width: 760px) {
 .course-journey.course-journey-retro { height: auto }
 .course-journey-retro .course-retro { position: static }
 .course-journey-retro .course-retro-frame { height: calc(100dvh - 160px) }
}
.course-task-toolbar { display: flex; align-items: center; justify-content: space-between; gap: 20px; border-bottom: 1px solid #d6e0d8; padding-bottom: 10px; margin: 15px 0 25px }
.course-task-toolbar > span { font-size: 11px; color: #87948c }
.task-mode { display: flex; gap: 20px }
.task-mode button { border: 0; border-bottom: 2px solid transparent; padding: 10px 0; background: none; color: #708177; font: inherit; font-size: 14px; cursor: pointer }
.task-mode button[aria-pressed=true] { color: #246c53; border-bottom-color: #246c53 }
.course-comparison-options { margin: 22px 0 36px }
.course-comparison-options article { border-left: 2px solid #729786; padding: 0 22px }
.comparison-index { font-size: 11px; color: #7c9183; letter-spacing: 0.08em }
.course-comparison-options h2 { font-size: 19px !important; line-height: 1.6; margin: 8px 0 !important }
.course-comparison-options .button { margin-top: 10px }
.course-task-heading { margin-top: 10px }
.course-journey.course-journey-bench { height: 100%; max-width: none }
.course-journey-bench > .course-message { position: absolute; z-index: 5; inset: 26% 16px auto; width: min(600px, calc(100% - 32px)); margin: 0 auto }
.course-bench { position: absolute; inset: 0; background: #dce5e3 }
.course-bench iframe { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; display: block }
.course-bench-top { position: absolute; z-index: 1; top: 16px; right: var(--fg-page-gutter); max-width: calc(100% - var(--course-rail) - 48px); min-height: 48px; padding: 6px 10px 6px 12px; border: 1px solid var(--line); border-radius: 14px; background: #f8faf7f5; box-shadow: var(--shadow); display: flex; align-items: center; justify-content: space-between; gap: 12px }
.course-bench-top strong { font-size: 14px }
.bench-task-name { font-size: 12px; color: #647b6e; margin-left: 12px }
.course-bench-top p { font-size: 11px; color: #537164; margin: 2px 0 }
.bench-tools { display: flex; gap: 8px; flex: none }
.bench-tools button { font-size: 12px; white-space: nowrap }
.bench-principle { position: absolute; right: var(--fg-page-gutter); top: 88px; width: min(560px, calc(100% - 32px)); max-height: calc(100% - 88px - var(--course-tools-space)); overflow: auto; background: #fafcf9; border: 1px solid #c9d9cd; border-radius: 14px; box-shadow: 0 14px 45px #203e3524; padding: 20px; z-index: 4 }
@media (max-width: 1024px) {
 .bench-task-name { display: none }
}
@media (max-width: 760px) {
 .course-bench-top { top: 66px; left: var(--fg-page-gutter); max-width: none; gap: 6px }
 .course-bench-top strong, .bench-tools button { font-size: 12px }
 .bench-principle { top: 138px; max-height: calc(100% - 138px - var(--course-tools-space)) }
}
.bench-principle > button { float: right }
.bench-principle > p { font-size: 12px; color: #6c8376 }
@media (max-width: 700px) {
 .course-task-toolbar { align-items: flex-start; flex-direction: column; gap: 8px }
 .course-comparison-options { gap: 25px }
}

.course-journey { max-width: 1260px; margin: 0 auto; color: var(--fg-text, #203f35) }
.course-body { max-width: 1080px; margin: 0 auto }
.course-heading { margin-bottom: 24px }
.course-heading h1 { font-size: 28px; margin: 7px 0 12px }
.course-heading p { color: #4e695c; line-height: 1.8 }
.course-result-heading { display: grid; grid-template-columns: minmax(0, 1fr) minmax(188px, 222px); grid-template-rows: auto 1fr; gap: 0 28px; align-items: start }
.course-result-heading .course-result-title { grid-area: 1/1 }
.course-result-title p { margin: 0 }
.course-result-heading .result-grade { grid-area: 1/2/3/3; align-self: center }
.course-result-context { margin: 0 }
@media (max-width: 760px) {
 .course-result-heading { display: flex; flex-direction: column; align-items: stretch; gap: 12px }
 .course-result-heading .result-grade { align-self: stretch }
 .course-result-heading h1 { margin-bottom: 0 }
}
.course-body h2 { font-size: 20px; margin: 22px 0 13px }
.course-body h3 { font-size: 17px; margin: 0 0 10px }
.course-body p { line-height: 1.8; margin: 8px 0 }
.course-target { display: flex; justify-content: space-between; align-items: center; gap: 18px; flex-wrap: wrap; background: #eaf3ed; padding: 18px 22px; border-radius: 12px; margin: 18px 0 }
.course-target p { margin: 2px 0 }
.course-card { background: #fff; border: 1px solid #d9e6de; border-radius: 12px; padding: 20px; margin: 16px 0; min-width: 0 }
.course-card h2:first-child { margin-top: 0 }
.course-card .button { margin: 8px 8px 0 0 }
.course-card-head { display: flex; justify-content: space-between; gap: 10px; flex-wrap: wrap }
.course-card-head span, .course-muted { font-size: 13px; color: #577466 }
.course-pair-grid, .course-route-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 18px }
.course-pair-grid .course-card, .course-route-grid .course-card { margin: 0 }
.course-route-grid { margin: 16px 0 24px }
.course-knowledge { margin: 18px 0 }
.course-journey summary { cursor: pointer; color: #236c51 }
.course-journey details > p { margin-top: 12px }
.course-molecules { display: grid; grid-template-columns: 1fr 1fr; gap: 15px }
.course-molecules img { width: 100%; max-height: 280px; object-fit: contain; background: white }
.course-molecules figure { margin: 18px 0 }
.course-structure { display: block; max-width: 420px; width: 100%; max-height: 300px; object-fit: contain; background: white }
.course-field { display: flex; flex-direction: column; gap: 7px; margin: 18px 0; max-width: 850px }
.course-field input, .course-field select, .course-field textarea, .course-card > textarea { width: 100%; min-width: 0; border: 1px solid #b5cdc0; border-radius: 7px; background: #fff; padding: 10px 12px; color: #203f35; font: inherit }
.course-journey textarea { min-height: 90px; width: 100%; resize: vertical; box-sizing: border-box }
.course-check { display: flex; gap: 10px; align-items: center; margin: 12px 0 }
.course-check input { width: 18px; height: 18px }
.course-journey fieldset { border: 1px solid #c5d8cc; border-radius: 10px; padding: 16px 20px }
.course-journey legend { font-weight: 600; padding: 0 6px }
.course-actions { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; margin: 24px 0 }
.course-message { padding: 14px 18px; background: #e6f1e9; border-left: 3px solid #378267; margin: 16px 0; line-height: 1.8 }
.course-message.error { background: #fff0e7; border-left-color: #b26737 }
.course-message .button { margin: 8px }
.course-complete { color: #1e7454; font-weight: 600 }
.course-table-wrap { overflow-x: auto; margin: 20px 0 }
.course-table { border-collapse: collapse; width: 100%; font-size: 14px }
.course-table caption { text-align: left; padding-bottom: 12px }
.course-table th, .course-table td { border-bottom: 1px solid #dbe6df; padding: 12px 10px; text-align: left; white-space: normal; min-width: 120px }
.course-table th:first-child { min-width: 170px }
.course-reading { border: 1px solid #bed4c7; background: white; color: #205c45; padding: 8px 11px; border-radius: 7px; font: inherit; cursor: pointer; text-align: left }
.course-reading[aria-pressed=true] { background: #dcefe2; border-color: #398360; box-shadow: inset 0 0 0 1px #398360 }
.course-evidence-list { display: flex; flex-direction: column; align-items: flex-start; gap: 8px }
.course-bar { display: grid; grid-template-columns: minmax(150px, 1fr) 2fr auto; gap: 14px; align-items: center; margin: 13px 0; font-size: 14px }
.course-bar meter { width: 100%; accent-color: #34835f }
.course-card figure { margin: 20px 0 }
.course-card figure img { display: block; max-width: 100%; max-height: 650px; object-fit: contain; background: white }
.course-card figcaption { font-size: 13px; color: #607768; margin-top: 10px }
@media (max-width: 760px) {
 .course-pair-grid, .course-route-grid, .course-molecules { grid-template-columns: 1fr }
 .course-body h1 { font-size: 24px }
 .course-card { padding: 16px }
 .course-target { padding: 16px }
 .course-bar { grid-template-columns: 1fr auto }
 .course-bar meter { grid-row: 2; grid-column: 1/-1 }
 .course-journey .button { white-space: normal }
}
</style>
