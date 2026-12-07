<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { dock } from '../../stores/dock.js'
import { loadCourseCatalog } from '../../services/courseJourney.js'
import { PAPER_FIELDS, downloadNotebookFile, foundationScore,
  latestSubmission, notebookContext, notebookReadings, notebookRouteName, operationGroups,
  priorPaperNote, readNotebookNote, reportSections, saveNotebookNote, saveSubmission } from '../../services/courseNotebook.js'
import NotebookTabs from '../../notebook/NotebookTabs.vue'
import PaperReader from '../../notebook/PaperReader.vue'
import TeacherReport from './TeacherReport.vue'
import AiLearningGuide from './AiLearningGuide.vue'
import { PAPER_GUIDES } from '../../services/notebookGuides.js'
import guideQuestions from '../../services/courseGuideQuestions.json'
import { gradeDisplay, gradeOf, preparationCitation, syncGrade, usesWorkflowGrade, usesPortfolioGrade } from '../../services/courseGrade.js'

const dialog = ref(null)
const selected = ref('report')
const catalog = ref(null)
const status = ref('')
const storageRevision = ref(0)
const loading = ref(false)
const loadError = ref('')
const chosenRun = ref('')
const activeReader = ref(null)
const fullTextUnavailable = ref(false)
let requestedAnchor
const context = computed(() => {
  storageRevision.value
  return notebookContext({ ...dock.course, runId: dock.notebookRunId || dock.course?.runId }, catalog.value)
})
const title = computed(() => reportRow.value ? titleForRun(reportRow.value.run) : context.value.definition?.title || dock.course?.taskTitle
  || context.value.routeIds.map(notebookRouteName).join('、') || '异槲皮苷制备实验')
const papers = computed(() => (catalog.value?.routes || []).map(route => {
  const paper = {...route,...PAPER_GUIDES[route.id]}
  const questions = paper.questions?.map(question => {
    const guideId = paper.sourceId + ':' + question.id
    return {...question,guideId,...guideQuestions[guideId]}
  })
  return {...paper,questions}
}))
const previewOnly = computed(() => {
  const paper = papers.value.find(item => item.sourceId === selected.value)
  return Boolean(paper?.guideUrl && (!paper.url || fullTextUnavailable.value))
})
const paperOrder = ['r1-a', 'r1-b', 'r2', 'r3', 'r2-extension']
const tabs = computed(() => [
  { id: 'report', label: '实验报告', short: '报告' }, { id: 'compare', label: '路线比较', short: '比较' },
  ...paperOrder.flatMap(id => {
    const paper = papers.value.find(item => item.id === id)
    return paper ? [{ id: paper.sourceId, label: notebookRouteName(id) + ' 文献笔记', short: id === 'r2-extension' ? '拓展' : notebookRouteName(id).split(' ')[0] }] : []
  }), { id: 'review', label: '教师阅览', short: '阅览' },
])
const tabState = computed(() => ({ selected: selected.value, open: dock.notebookOpen, revision: 0 }))
const toc = computed(() => [ ['purpose', '实验目的与内容'], ['principle', '1 实验原理'], ['plan', '2 实验方案'],
  ...(resultFields.value.length ? [['results', '3 实验结果与处理分析']] : []),
  ['conclusion', '4 结论与改进'], ['references', '参考文献'] ])
const sections = { purpose: '我的实验目的', principle: '我的原理解读', plan: '我的方案与操作记录', conclusion: '我的结论与改进' }
const reportGuides = {
  purpose: '从你选的路线出发，写明你要制备什么、想观察哪种变化，以及你准备用什么证据判断。',
  principle: '对照起始物和目标产物，指出要改变和要保留的结构，再联系本路线的一项关键操作。',
  plan: '根据本轮方案写出实验组、关键操作及取样安排。可以选一个动作说明它为什么放在这个步骤。',
  conclusion: '选择本轮最能支持判断的一项已有证据，说明它支持的结论，并写出下一次准备验证的一点。',
  results: '先写样品编号、指标和时点，再说这个读数支持哪一个判断。把文献参照与自己的操作记录分开写。',
  structure: '先注明证据类型。质谱可支持分子质量的判断，核磁可进一步核对连接位置或构型。把判断对应到本页实际提供的记录。',
  pairEvidence: '先对照两条路线的目标、指标和单位，再对比条件相近的证据。条件不一致时，可以比较操作差异。',
}

async function ensureCatalog() {
  if (loading.value || catalog.value) return
  loading.value = true
  loadError.value = ''
  try { catalog.value = await loadCourseCatalog() }
  catch (e) { loadError.value = e.message }
  finally { loading.value = false }
}

watch(() => dock.notebookOpen, open => {
  if (!open) return
  storageRevision.value++
  chosenRun.value = dock.notebookRunId || dock.course?.runId || ''
  selected.value = dock.notebookPaperId || 'report'
  status.value = ''
  dialog.value?.showModal()
  document.getElementById('notebook-launcher')?.setAttribute('aria-expanded', 'true')
  ensureCatalog()
})
watch(selected, () => { fullTextUnavailable.value = false; requestedAnchor = null; activeReader.value = null })
watch(tabs, values => {
  if (!values.some(tab => tab.id === selected.value)) selected.value = 'report'
})
function close() {
  dock.notebookOpen = false
  dock.notebookRunId = ''
  dock.notebookPaperId = ''
  document.getElementById('notebook-launcher')?.setAttribute('aria-expanded', 'false')
}
function navigate(id, event) {
  const ids = tabs.value.map(tab => tab.id)
  const i = ids.indexOf(id)
  const next = { ArrowDown: (i+1)%ids.length, ArrowUp: (i+ids.length-1)%ids.length, Home: 0, End: ids.length-1 }[event.key]
  if (next === undefined) return
  event.preventDefault()
  selected.value = ids[next]
  nextTick(() => document.getElementById('course-book-tab-' + selected.value)?.focus())
}
function jump(id) {
  const container = dialog.value?.querySelector(matchMedia('(max-width:700px)').matches ? '.course-report' : '.nb-report-reader')
  const section = document.getElementById('course-book-section-' + id)
  if (container && section) container.scrollTo({top: container.scrollTop + section.getBoundingClientRect().top - container.getBoundingClientRect().top - 16})
}
const reportKey = computed(() => reportRow.value ? 'run:' + reportRow.value.run.plan.runId : context.value.key)
function note(id) { storageRevision.value; return readNotebookNote(reportKey.value + ':' + id) }
function persist(key, value) {
  try { saveNotebookNote(key, value); storageRevision.value++; status.value = '已保存于当前浏览器' }
  catch { status.value = '浏览器未能保存，请复制当前笔记备份。' }
}
function saveNote(id, value) { persist(reportKey.value + ':' + id, value) }
function paperKey(paper, field) { return `literature:${paper.sourceId || paper.id}:${field}` }
function paperNote(paper, field) {
  storageRevision.value
  const fallback = field === 'summary' ? context.value.key + ':paper:' + paper.id : ''
  return readNotebookNote(paperKey(paper, field), fallback)
}
function paperRun(paper) {
  return runViews.value.find(row => row === reportRow.value && row.run.plan.routeId === paper.id)
}
function guideKey(paper, field) {
  const run = paperRun(paper)?.run
  return (run ? 'run:' + run.plan.runId : 'route:' + paper.id) + ':guide:' + field
}
function guideValue(paper, field) {
  storageRevision.value
  const fallback = ['choice', 'locator'].includes(field) ? 'route:' + paper.id + ':guide:' + field : ''
  return readNotebookNote(guideKey(paper, field), fallback)
}
function questionKey(paper, question, field) { return paperKey(paper, `qa:${question.id}:${field}`) }
function questionValue(paper, question, field) {
  storageRevision.value
  return readNotebookNote(questionKey(paper, question, field))
}
function saveAnswer(paper, question, value) { persist(questionKey(paper, question, 'answer'), value) }
function originalLocation(question) { return `PDF 第 ${question.anchor.page} 页 · ${question.anchor.location}` }
function anchorPage(anchor) { return previewOnly.value ? anchor.guidePage : anchor.page }
function revealReaderFrameOnMobile() {
  if (!matchMedia('(max-width:620px)').matches) return
  const paper = dialog.value?.querySelector('.notebook-paper:not([hidden])')
  const frame = paper?.querySelector('.notebook-reader')
  if (!paper || !frame) return
  paper.scrollTop = Math.max(0, paper.scrollTop + frame.getBoundingClientRect().top - paper.getBoundingClientRect().top)
}
function openQuestionSource(paper, question) {
  requestedAnchor = question.anchor
  persist(questionKey(paper, question, 'location'), originalLocation(question))
  revealReaderFrameOnMobile()
  activeReader.value?.goToPage(anchorPage(question.anchor))
}
function setPaperReader(reader) {
  if (!reader || reader === activeReader.value) return
  activeReader.value = reader
  if (requestedAnchor) reader.goToPage(anchorPage(requestedAnchor))
}
function guideReadings(paper) { return paperRun(paper)?.readings || [] }
function chosenReading(paper) { return guideReadings(paper).find(reading => reading.key === guideValue(paper, 'reading')) }
function explanationKey(paper) { return 'explanation:' + chosenReading(paper)?.key }
function evidenceLine(reading, run) {
  return [reading.sampleId, reading.label, reading.value, reading.time == null ? '' : `${reading.time} min`, readingMethod(reading, run), reading.source].filter(Boolean).join(' · ')
}
function readingMethod(reading, run) {
  if (run.plan.routeId === 'r1-b') {
    if (reading.metric === 'isoquercitrin') return '异槲皮苷 HPLC 方法'
    if (reading.metric === 'quercetin') return '槲皮素 HPLC 方法'
  }
  if (/nmr|hmbc/i.test(reading.metric)) return '核磁共振'
  if (/mass|ms/i.test(reading.metric)) return '质谱'
  return catalog.value?.methods?.find?.(method => method.id === run.result?.methodId)?.label || ''
}
function historicNotes(paper) {
  const reading = chosenReading(paper)
  return [...PAPER_FIELDS.slice(0, 4).map(([field, label]) => [label, paperNote(paper, field)]),
    ['此前的原文定位', guideValue(paper, 'locator')], ['此前的实验前判断', guideValue(paper, 'choice')],
    ['此前选取的证据', reading ? evidenceLine(reading, paperRun(paper).run) : ''],
    ['此前的证据解释', reading ? guideValue(paper, explanationKey(paper)) : ''],
  ].flatMap(([label, text]) => text ? [{ label, text }] : [])
}
function questionCitationId(paper, question) { return `qa-reference:${paper.id}:${question.id}` }
function questionCitation(paper, question) {
  return note(questionCitationId(paper, question)) || null
}
function citedQuestions(paper) {
  return (paper.questions || []).flatMap(question => questionCitation(paper, question) || [])
}
function includeAnswer(paper, question) {
  const answer = questionValue(paper, question, 'answer').trim()
  if (!reportRow.value || !answer) return
  const location = questionValue(paper, question, 'location')
  saveNote(questionCitationId(paper, question), { id: question.id, prompt: question.prompt, answer,
    location: location || originalLocation(question), located: Boolean(location) })
}
function citationIsCurrent(paper, question) {
  const existing = questionCitation(paper, question)
  return existing?.answer === questionValue(paper, question, 'answer').trim() && existing.located === Boolean(questionValue(paper, question, 'location'))
}
function titleForRun(run) { return catalog.value?.tasks.find(t => t.id === run.plan.taskId)?.title || notebookRouteName(run.plan.routeId) }
function sampleLabel(run, sample) {
  return catalog.value?.tasks.find(t => t.id === run.plan.taskId)?.groups.find(g => g.id === sample.conditionId)?.label || sample.conditionId
}
const runViews = computed(() => context.value.runs.map(run => ({ run, readings: notebookReadings(run, context.value.comparison), operations: operationGroups(run) })))
const reportRow = computed(() => runViews.value.find(row => row.run.plan.runId === chosenRun.value)
  || runViews.value.find(row => row.run === context.value.current) || runViews.value[0])
const reportPapers = computed(() => papers.value.filter(paper => reportRow.value?.run.plan.routeId === paper.id || note('reference:' + paper.id) || citedQuestions(paper).length))
const pairReady = computed(() => context.value.definition?.routes.every(id => runViews.value.some(row => row.run.plan.routeId === id && row.readings.length)))
const resultFields = computed(() => reportSections(reportRow.value?.readings || [], pairReady.value))
const priorComparisonNotes = computed(() => reportKey.value !== context.value.key ? toc.value.flatMap(([id,label]) => {
  const value = readNotebookNote(context.value.key + ':' + id)
  return value ? [[label, value]] : []
}) : [])
const grading = computed(() => gradeOf(reportRow.value?.run.plan.runId).data)
const notebookGrade = computed(() => gradeDisplay(grading.value))
watch([()=>dock.notebookOpen,reportRow],([open,row])=>{
  if (open && row?.run.result && row.run.grading) void syncGrade(row.run)
})
const score = computed(() => {
  if (!reportRow.value?.run.result) return null
  if (!reportRow.value.run.grading) return foundationScore(reportRow.value.run, reportRow.value.operations, reportRow.value.readings)
  const data = grading.value?.score
  if (!data) return null
  return {total:data.total,max:data.max,rules:data.rows.filter(row=>row.autoMax).map(row=>({
    step:row.step,label:row.title,points:row.points,max:row.autoMax,evidence:row.checks.map(check=>check.evidence).join(' · '),
  }))}
})
const submission = computed(() => { storageRevision.value; return reportRow.value && latestSubmission(reportRow.value.run.plan.runId) })
const repoNotes = computed(() => context.value.comparison?.notes?.savedAt ? context.value.comparison.notes : null)
const resultEvidence = computed(() => reportRow.value?.readings.map(reading =>
  `${reading.sampleId} ${reading.label} ${reading.value} ${reading.source}`).join('\n') || '')
const comparisonEvidence = computed(() => runViews.value.flatMap(({run,readings}) => readings.map(reading =>
  `${notebookRouteName(run.plan.routeId)} ${reading.sampleId} ${reading.label} ${reading.value} ${reading.source}`)).join('\n'))
const teacherReport = computed(() => {
  if (!reportRow.value) return null
  const { run, operations, readings } = reportRow.value
  const paper = papers.value.find(item => item.id === run.plan.routeId)
  const chosen = paper && chosenReading(paper)
  const preferred = readings.filter(reading => reading.selected || reading.key === chosen?.key)
  const textSections = entries => entries.flatMap(([title, text]) => text.trim() ? [{ title, text }] : [])
  const preparation = usesWorkflowGrade(run)
    ? [run.grading.preparation?.reason,preparationCitation(run)].filter(Boolean).join('\n')
    : ''
  return {
    title: title.value, route: notebookRouteName(run.plan.routeId), runId: run.plan.runId,
    completed: Boolean(run.result), finishedAt: run.completedAt ? new Date(run.completedAt).toLocaleString('zh-CN', { hour12: false }) : '',
    score: score.value, grading:grading.value, gradingVersion:run.grading?.version, operations,
    samples: run.plan.groups.map(sample => ({ id: sample.sampleId, label: sampleLabel(run, sample) })),
    sections: textSections([
      ['实验目的', note('purpose')], ['我的预测', paper ? guideValue(paper, 'choice') : ''],
      ['路线原理', note('principle')], ['本轮方案依据', preparation], ['实验方案与操作记录', note('plan')],
    ]),
    readings: (preferred.length ? preferred : readings).map(reading => ({
      ...reading, method: readingMethod(reading, run),
      note: reading.key === chosen?.key ? guideValue(paper, explanationKey(paper)) : '',
    })),
    analysis: textSections([
      ['结果判断与调整', usesWorkflowGrade(run) ? run.conclusion?.reason || '' : ''],
      ['结果分析', note('results')], ...(resultFields.value.some(field => field.id === 'structure') ? [['结构证据判读', note('structure')]] : []),
    ]),
    conclusion: note('conclusion'),
    comparison: pairReady.value ? [note('pairEvidence'), repoNotes.value?.conclusion].filter(Boolean).join('\n') : '',
    references: reportPapers.value.map(item => ({ id: item.id, title: item.citation, text: note('reference:' + item.id), questions: citedQuestions(item) })),
  }
})
function collectReport() {
  const body = dialog.value.querySelector('.nb-report-paper')
  const copy = body.cloneNode(true)
  const fields = body.querySelectorAll('textarea')
  copy.querySelectorAll('textarea').forEach((element, i) => element.replaceWith(document.createTextNode(fields[i].value)))
  copy.querySelectorAll('button, [data-report-control]').forEach(element => element.remove())
  copy.querySelectorAll('details').forEach(element => element.open = true)
  const scratch = document.createElement('div')
  scratch.style.position='fixed'; scratch.style.left='-10000px'; scratch.append(copy)
  dialog.value.append(scratch)
  const text = copy.innerText
  scratch.remove()
  return text
}
function exportReport() { downloadNotebookFile('FlavoLab-实验报告.txt', collectReport(), 'text/plain;charset=utf-8') }
function submitReport() {
  const run = reportRow.value?.run
  const hasConclusion = note('conclusion').trim() || (usesWorkflowGrade(run) && run.conclusion?.reason?.trim())
  if (!score.value || !hasConclusion) { status.value = '完成实验并填写结论后可以提交。'; return }
  try {
    saveSubmission(reportRow.value.run.plan.runId, collectReport(), score.value, resultFields.value.map(field => field.id))
    storageRevision.value++
    status.value = '报告快照已保存于当前浏览器。'
  } catch { status.value = '未能保存提交版本，请先导出报告。' }
}
function downloadSubmission() {
  const document = submission.value
  if (document) downloadNotebookFile(`FlavoLab-评阅包-${document.runId}-v${document.version}.json`, JSON.stringify(document, null, 2), 'application/json')
}
function printReport() {
  if (document.querySelector('body > .nb-print-view')) return
  const output = document.createElement('article')
  output.className = 'nb-print-view'
  output.textContent = collectReport()
  document.body.append(output)
  window.addEventListener('afterprint', () => output.remove(), { once: true })
  window.print()
}
</script>

<template>
  <dialog ref="dialog" id="course-notebook" aria-label="实验记录本" @close="close">
    <button type="button" class="close-button notebook-close" aria-label="关闭实验记录本" autofocus @click="dialog.close()">×</button>
    <div class="notebook-layout">
      <div class="notebook-tabs" role="tablist" aria-label="实验记录本页签" aria-orientation="vertical">
        <NotebookTabs :tabs="tabs" :state="tabState" prefix="course-book" @select="selected = $event" @navigate="navigate" />
      </div>
      <div class="notebook-pages">
        <section id="course-book-page-report" role="tabpanel" aria-labelledby="course-book-tab-report" class="course-report" :hidden="selected !== 'report'">
          <div class="nb-report-reader" tabindex="0" aria-label="报告正文">
            <article class="nb-report-paper">
              <header class="report-running-head"><span>FlavoLab</span><span>实验记录本</span></header>
              <h1>实验报告</h1><p>{{ title }}</p><p v-if="reportRow"><small>实验编号 {{ reportRow.run.plan.runId }}</small></p>
              <section v-for="[id, label] in toc" :id="'course-book-section-'+id" :key="id" class="nb-section">
                <h2>{{ label }}</h2>
                <template v-if="id==='purpose'"><p>{{ context.definition?.focus || '以异槲皮苷为目标产物，结合所选路线、实验操作和检测证据作出判断。' }}</p></template>
                <template v-if="id==='principle'">
                  <p v-if="!papers.length && loading">正在加载实验目录…</p>
                  <div v-for="paper in reportPapers" :key="paper.id"><h3>{{ notebookRouteName(paper.id) }}</h3><p>{{ paper.principle }}</p></div>
                </template>
                <template v-if="id==='plan'">
                  <p v-if="!reportRow && !dock.course?.planPreview">选择实验任务并确认方案后，可填写本轮报告。</p>
                  <div v-if="dock.course?.planPreview && !context.current"><h3>{{ dock.course.taskTitle }}</h3><p>{{ dock.course.planPreview.common }}</p><p>已选实验组：{{ dock.course.planPreview.groups.join('、') || '尚未选择' }}</p></div>
                  <div v-for="{run, operations} in reportRow ? [reportRow] : []" :key="run.plan.runId">
                    <h3>{{ notebookRouteName(run.plan.routeId) }} · {{ titleForRun(run) }}</h3>
                    <p>状态：{{ run.result ? '检测已完成' : run.progress?.stage || '方案已确认' }}</p>
                    <ul><li v-for="sample in run.plan.groups" :key="sample.sampleId">{{ sample.sampleId }}：{{ sampleLabel(run, sample) }}</li></ul>
                    <details v-for="group in operations" :key="group.label"><summary>{{ group.label }} 操作记录（{{ group.entries.length }} 条）</summary><ol><li v-for="(entry,i) in group.entries" :key="i">{{ entry }}</li></ol></details>
                  </div>
                </template>
                <template v-if="id==='results'">
                  <div v-for="{run, readings} in reportRow ? [reportRow] : []" :key="run.plan.runId">
                    <h3>{{ notebookRouteName(run.plan.routeId) }}</h3>
                    <ul><li v-for="reading in readings" :key="reading.key">{{ reading.sampleId }} · {{ reading.label }}{{ reading.time == null ? '' : ' · ' + reading.time + ' min' }}：{{ reading.value }}<strong v-if="reading.selected">（已选证据）</strong><br v-if="reading.source" /><small v-if="reading.source">来源：{{ reading.source }}</small></li></ul>
                    <p v-if="run.conclusion?.savedAt">已保存的路线分析：{{ run.conclusion.reason }} {{ run.conclusion.limit }}</p>
                  </div>
                  <div v-for="field in resultFields" :key="field.id">
                    <label><span>{{ field.label }}</span><small>{{ field.prompt }}</small><textarea :value="note(field.id)" maxlength="8000" @input="saveNote(field.id,$event.target.value)"></textarea></label>
                    <AiLearningGuide :key="reportKey" :draft="note(field.id)" :prompt="field.prompt"
                      :reference="reportGuides[field.id]" :stage="4" :evidence="field.id==='pairEvidence' ? comparisonEvidence : resultEvidence" />
                  </div>
                </template>
                <template v-if="id==='conclusion'"><p v-if="pairReady && repoNotes?.conclusion">已保存的跨路线结论：{{ repoNotes.conclusion }}</p></template>
                <template v-if="id==='references'">
                  <div v-for="paper in reportPapers" :key="paper.id" class="report-literature">
                    <h3>{{ notebookRouteName(paper.id) }} · {{ paper.citation }}</h3>
                    <p v-if="note('reference:'+paper.id)" class="book-preserve">{{ note('reference:'+paper.id) }}</p>
                    <div v-for="entry in citedQuestions(paper)" :key="entry.id" class="report-question">
                      <p><strong>{{ entry.prompt }}</strong><br><small>{{ entry.located ? '原文定位' : '推荐定位' }} · {{ entry.location }}</small></p>
                      <p class="book-preserve">{{ entry.answer }}</p>
                    </div>
                  </div>
                </template>
                <label v-if="sections[id]">{{ sections[id] }}<textarea :value="note(id)" maxlength="8000" @input="saveNote(id,$event.target.value)"></textarea></label>
                <AiLearningGuide v-if="sections[id]" :key="reportKey" :draft="note(id)" :prompt="sections[id]"
                  :reference="reportGuides[id]" :stage="id==='conclusion' ? 5 : 2"
                  :evidence="[title,id==='conclusion' ? resultEvidence : ''].filter(Boolean).join('\n')" />
              </section>
              <details v-if="priorComparisonNotes.length" class="nb-section" data-report-control><summary>此前保存的比较草稿</summary><p v-for="[label,value] in priorComparisonNotes" :key="label" class="book-preserve">{{ label }}<br />{{ value }}</p></details>
            </article>
          </div>
          <aside class="nb-report-sidebar">
            <div class="book-card"><div class="book-tools"><h2>报告目录</h2><button type="button" class="button secondary" @click="exportReport">导出报告</button><button type="button" class="button secondary" @click="printReport">打印 / 另存 PDF</button></div>
              <nav class="nb-report-toc" aria-label="报告目录"><button v-for="[id,label] in toc" :key="id" type="button" class="text-button" @click="jump(id)">{{ label }}</button></nav>
              <p v-if="status" role="status">{{ status }}</p>
            </div>
            <div class="book-card"><h2>本次实验</h2><p>{{ title }}</p><p v-if="context.comparison">本次比较已有 {{ runViews.filter(row=>row.run.result).length }} 份检测结果</p>
              <label v-if="runViews.length > 1" class="book-field">切换实验报告<select :value="reportRow?.run.plan.runId" @change="chosenRun = $event.target.value; status = ''"><option v-for="{run} in runViews" :key="run.plan.runId" :value="run.plan.runId">{{ notebookRouteName(run.plan.routeId) }} · {{ titleForRun(run) }}</option></select></label>
              <a v-if="reportRow && !reportRow.run.result && dock.course?.screen !== 'bench'" class="button secondary" :href="'#/experiments?view=bench&run='+encodeURIComponent(reportRow.run.plan.runId)" @click="dialog.close()">继续本轮实验</a>
              <button type="button" class="button secondary" @click="selected='compare'">查看路线比较</button>
            </div>
            <div v-if="score" class="book-card"><h2>{{ notebookGrade?.label || '基础评分' }}</h2>
              <p><strong>{{ notebookGrade?.total ?? score.total }} / {{ notebookGrade?.max ?? score.max }}</strong><span v-if="notebookGrade?.status"> · {{ notebookGrade.status }}</span></p>
              <a v-if="usesPortfolioGrade(reportRow?.run)" class="button secondary"
                href="#/experiments?view=history" @click="dialog.close()">查看课程评分</a>
              <button v-else class="button secondary" type="button" @click="selected='review'">查看教师阅览稿</button>
              <details class="guide-extras"><summary>报告快照</summary>
                <button class="button secondary" type="button" @click="submitReport">保存报告快照</button>
                <template v-if="submission"><p>已保存第 {{ submission.version }} 版</p><button class="button secondary" type="button" @click="downloadSubmission">导出快照 JSON</button></template>
              </details>
            </div>
            <div class="book-card"><h2>文献阅读</h2><p v-if="loading">正在加载…</p><p v-if="loadError" role="alert">{{ loadError }} <button type="button" @click="ensureCatalog">重试</button></p>
              <ul><li v-for="paper in papers" :key="paper.id"><button type="button" class="text-button" @click="selected=paper.sourceId||paper.id">{{ notebookRouteName(paper.id) }}</button></li></ul>
            </div>
          </aside>
        </section>
        <section id="course-book-page-compare" role="tabpanel" aria-labelledby="course-book-tab-compare" class="book-compare" :hidden="selected !== 'compare'">
          <h2>路线比较</h2>
          <template v-if="context.definition"><p>{{ context.definition.title }}</p><p>{{ context.definition.focus }}</p>
            <div v-for="id in context.definition.routes.filter(id => runViews.some(row=>row.run.plan.routeId===id && row.readings.length))" :key="id" class="book-card"><h3>{{ notebookRouteName(id) }}</h3>
              <div v-for="{run, readings} in runViews.filter(row=>row.run.plan.routeId===id && row.readings.length)" :key="run.plan.runId">
                <p>{{ titleForRun(run) }}</p><ul><li v-for="reading in readings" :key="reading.key">{{ reading.sampleId }} · {{ reading.label }}{{ reading.time == null ? '' : ' · ' + reading.time + ' min' }}：{{ reading.value }}<strong v-if="reading.selected">（已选证据）</strong></li></ul>
              </div>
            </div>
            <p v-if="repoNotes">已保存的比较结论：{{ repoNotes.conclusion || '未填写' }}</p>
            <AiLearningGuide v-if="pairReady" :key="context.key" :draft="repoNotes?.conclusion || ''"
              prompt="比较两条路线的证据与适用条件" :reference="reportGuides.pairEvidence" :stage="4" :evidence="comparisonEvidence" />
          </template>
          <p v-else>选择一项跨路线比较任务后，可在这里查看相应路线与已保存的结论。</p>
        </section>
        <section v-for="paper in papers" :key="paper.id" :id="'course-book-page-'+(paper.sourceId||paper.id)" role="tabpanel" class="notebook-paper" :aria-labelledby="'course-book-tab-'+(paper.sourceId||paper.id)" :hidden="selected !== (paper.sourceId||paper.id)">
          <PaperReader v-if="selected===paper.sourceId && dock.notebookOpen" :key="previewOnly ? paper.guideUrl : paper.sourceId" :ref="setPaperReader" :id="paper.sourceId" :url="previewOnly ? paper.guideUrl : paper.url" :label="notebookRouteName(paper.id) + (previewOnly ? ' 教学导读' : '')" :state="tabState" @unavailable="code => { if (paper.guideUrl && [401, 403, 404].includes(code)) fullTextUnavailable = true }" />
          <div v-if="selected===paper.sourceId" class="notebook-writing guided-paper">
            <h2>{{ notebookRouteName(paper.id) }} · 文献笔记</h2><p class="guide-citation">{{ paper.citation }} <a v-if="paper.originalUrl" :href="paper.originalUrl" target="_blank" rel="noopener">出版方</a><span v-if="paper.license"> · {{ paper.license }}</span></p>
            <p v-if="previewOnly" class="guide-locator">左侧为两页教学导读。下方定位按钮同时保留原论文的页码。<a :href="paper.originalUrl" target="_blank" rel="noopener">通过出版方阅读原文 ↗</a></p>
            <section v-for="question in paper.questions" :key="question.id" class="literature-question" :aria-labelledby="paper.sourceId+'-'+question.id">
              <h3 :id="paper.sourceId+'-'+question.id">{{ question.title }}</h3>
              <p :id="paper.sourceId+'-'+question.id+'-prompt'" class="literature-prompt">{{ question.prompt }}</p>
              <div class="guide-block"><h4>中文阅读提示</h4><p>{{ question.hint }}</p><p class="guide-terms">{{ question.terms }}</p></div>
              <div class="question-location">
                <button type="button" class="button secondary" @click="openQuestionSource(paper,question)">定位原文</button>
                <span>{{ originalLocation(question) }}<span v-if="questionValue(paper,question,'location')"> · 已记录</span></span>
              </div>
              <label class="book-field"><span>我的回答</span><textarea rows="4" maxlength="4000" :aria-describedby="paper.sourceId+'-'+question.id+'-prompt'" placeholder="指出你在原文中看到的依据，再用自己的话说明你的判断。" :value="questionValue(paper,question,'answer')" @input="saveAnswer(paper,question,$event.target.value)"></textarea></label>
              <div class="book-actions">
                <button v-if="reportRow" type="button" class="button secondary" :disabled="!questionValue(paper,question,'answer').trim() || citationIsCurrent(paper,question)" @click="includeAnswer(paper,question)">{{ citationIsCurrent(paper,question) ? '已引用到本轮报告' : questionCitation(paper,question) ? '更新本轮引用' : '引用到本轮报告' }}</button>
              </div>
              <AiLearningGuide :paper-question="question.guideId" :reference="question.reference"
                :draft="questionValue(paper,question,'answer')">
                <button type="button" class="text-button" @click="openQuestionSource(paper,question)">回看{{ originalLocation(question) }}</button>
              </AiLearningGuide>
            </section>
            <details class="guide-extras" :open="Boolean(paperNote(paper,'summary'))"><summary>补充笔记</summary><label class="book-field">我还想记下<textarea rows="3" maxlength="8000" :value="paperNote(paper,'summary')" @input="persist(paperKey(paper,'summary'),$event.target.value)"></textarea></label></details>
            <details v-if="historicNotes(paper).length || priorPaperNote(paper.sourceId)" class="guide-extras"><summary>此前保存的阅读笔记</summary><p v-for="{label,text} in historicNotes(paper)" :key="label" class="book-preserve">{{ label }}<br>{{ text }}</p><p v-if="priorPaperNote(paper.sourceId)" class="book-preserve">{{ priorPaperNote(paper.sourceId) }}</p></details>
            <p v-if="status" role="status">{{ status }}</p>
          </div>
        </section>
        <section id="course-book-page-review" role="tabpanel" aria-labelledby="course-book-tab-review" class="book-compare teacher-pane" :hidden="selected !== 'review'">
          <p v-if="selected==='review' && usesPortfolioGrade(reportRow?.run)">
            教师在两个主探究提交后统一评阅。
            <a href="#/experiments?view=history" @click="dialog.close()">打开课程评分</a>
          </p>
          <TeacherReport v-else-if="selected==='review'" :report="teacherReport" :student-name="note('studentName')" :class-name="note('className')" @identity="saveNote" />
        </section>
      </div>
    </div>
  </dialog>
</template>

<style scoped>
#course-notebook {
  width: min(1480px, calc(100% - 64px));
  max-width: none;
  height: calc(100dvh - 64px);
  max-height: 960px;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  color: var(--ink);
  overflow: hidden;
  box-shadow: none;
}

#course-notebook[open] {
  display: flex;
  flex-direction: column;
}

#course-notebook [hidden] {
  display: none !important;
}

#course-notebook::backdrop {
  background: #17352f70;
  backdrop-filter: blur(3px);
}

.course-report {
  display: grid;
  grid-template-columns: minmax(0, 1.45fr) minmax(280px, 1fr);
  overflow: hidden !important;
}

.nb-report-sidebar {
  overflow: auto;
  background: #f3f6f4;
  padding: 26px 22px 45px;
}

.book-card {
  border-radius: 14px;
  background: white;
  padding: 16px;
  margin: 0 0 16px;
  overflow-wrap: anywhere;
}

.book-tools {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-right: 28px;
}

.book-tools h2 {
  margin-right: auto;
}

.book-card h2 {
  font-size: 18px;
  margin-block: 0 10px;
}

.book-card ul {
  margin: 0;
  padding-left: 18px;
}

.book-card li {
  margin: 8px 0;
}

.nb-report-toc button {
  display: block;
  width: 100%;
  text-align: left;
  padding: 5px 8px;
  background: transparent;
  border: 0;
  border-radius: 5px;
  color: var(--ink);
  font-size: 14px;
  line-height: 1.6;
  box-shadow: none;
}

.nb-report-toc button:hover,
.nb-report-toc button:focus-visible {
  background: var(--mint);
  color: var(--teal);
}

:global(body:has(#course-notebook[open]) #tutor-launcher) {
  visibility: hidden;
}

.book-compare,
.book-citation {
  padding: 28px 46px 36px 28px;
  overflow: auto;
  overflow-wrap: anywhere;
}

.book-compare .book-card {
  background: #f3f6f4;
}

.book-preserve {
  white-space: pre-wrap;
}

.notebook-writing {
  overflow-wrap: anywhere;
}

.notebook-writing h2 {
  margin-right: 28px;
}

.book-field {
  display: grid;
  gap: 6px;
  margin: 12px 0;
}

.book-field :is(input, select, textarea) {
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
}

.book-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.book-review {
  max-width: 640px;
}

.book-snapshot {
  font-family: inherit;
  overflow-wrap: anywhere;
  background: #f3f6f4;
  padding: 16px;
}

.nb-section label small {
  display: block;
  font-weight: normal;
}

.notebook-writing .notebook-note textarea {
  min-height: 4em;
}

.notebook-writing .notebook-note:last-of-type textarea {
  min-height: 8em;
}

.teacher-pane {
  padding: 0;
}

.guided-paper h2 {
  margin-bottom: 8px;
}

.guide-citation {
  font-size: 14px;
  color: var(--muted);
  margin: 0 0 14px;
}

.guide-locator {
  font-size: 13px;
  color: #326459;
}

.literature-question {
  border-top: 1px solid #d5e3db;
  padding: 16px 0 20px;
}

.literature-question h3 {
  font-size: 18px;
  line-height: 1.4;
  margin: 0 0 8px;
}

.literature-prompt {
  margin: 0 0 12px;
}

.guide-block {
  padding: 10px 12px;
  background: #f1f6f3;
  border-left: 3px solid #99b9ad;
  border-radius: 0 8px 8px 0;
  font-size: 0.92em;
}

.guide-block h4,
.guide-block p {
  margin: 0 0 4px;
}

.guide-block .guide-terms {
  margin: 4px 0 0;
  color: #326459;
  font-size: 0.94em;
}

.question-location {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: 10px;
  font-size: 13px;
  color: #326459;
}

.guided-paper :is(.literature-question, .guide-extras) textarea {
  min-height: 0;
  resize: vertical;
  width: 100%;
}

.guide-extras {
  margin: 12px 0;
}

.guide-extras summary {
  cursor: pointer;
}

.report-question {
  border-left: 2px solid #b0cbbd;
  padding-left: 10px;
  margin: 8px 0;
}

.report-question p {
  margin: 4px 0;
}

.notebook-tabs :deep(button) {
  gap: 2px;
  padding: 4px;
  align-content: center;
}

.notebook-tabs :deep(.icon) {
  width: 18px;
  height: 18px;
}

.notebook-tabs :deep(.notebook-tab-text) {
  font-size: 10px;
  line-height: 1.15;
}

@media (max-width: 700px) {
  #course-notebook {
    width: calc(100% - 16px);
    height: calc(100dvh - 24px);
    max-height: none;
  }

  .course-report {
    display: block;
    overflow: auto !important;
  }

  .nb-report-reader {
    min-height: 0;
    height: auto;
    overflow: visible;
  }

  .nb-report-sidebar {
    overflow: visible;
    padding: 16px 14px;
  }

  .book-compare,
  .book-citation {
    padding: 20px 14px;
  }

  .notebook-tabs {
    overflow: auto;
  }

  .notebook-close {
    top: 8px;
    right: 8px;
  }
}
</style>
