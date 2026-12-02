import { COMPARISONS, comparisonById, readRun, records, routeFor, currentStandard, readingKey, readingText } from './courseJourney.js'

const notesKey = 'flavoglycolab.course.notebook.v1'
const oldKey = 'flavoglycolab.workbench.v1'
const reportPrefix = 'flavoglycolab.course.report.v1.'

export const PAPER_FIELDS = [
  ['locator', '原文定位'], ['evidence', '我提取的条件或证据'], ['understanding', '我对本路线的理解'], ['question', '待核对的文献问题'], ['summary', '个人小结'],
]

function readLocal(key, storage) {
  try { return JSON.parse(storage.getItem(key) || 'null') }
  catch { return null }
}

export function notebookContext(context, catalog, storage = localStorage) {
  const current = context?.runId ? readRun(context.runId, storage) : null
  const caseId = context?.caseId || current?.plan.context?.inquiryId
  const comparison = caseId ? comparisonById(caseId, storage) : null
  const definition = COMPARISONS.find(item => item.id === comparison?.kind)
  const related = comparison ? records(storage).filter(r => comparison.runIds.includes(r.plan.runId)) : []
  const selected = (definition?.routes || []).flatMap(id => {
    const completed = related.filter(r => r.plan.routeId === id && currentStandard(r, catalog))
    const run = completed.find(r => r.plan.runId === comparison.selected?.[id]) || completed[0]
    return run ? [run] : []
  })
  const runs = definition ? [...new Map([...selected, ...(current ? [current] : [])].map(r => [r.plan.runId, r])).values()] : current ? [current] : []
  const routeIds = definition?.routes || (current || context?.routeId ? [current?.plan.routeId || context.routeId] : [])
  const key = comparison ? 'comparison:' + comparison.id : current ? 'run:' + current.plan.runId : routeIds.length ? 'route:' + routeIds[0] : 'course'
  return { current, comparison, definition, runs, routeIds, key }
}

export function readNotebookNote(key, fallback, storage = localStorage) {
  const all = readLocal(notesKey, storage) || {}
  return all[key] ?? (fallback ? all[fallback] : undefined) ?? ''
}

export function saveNotebookNote(key, value, storage = localStorage) {
  const all = readLocal(notesKey, storage) || {}
  storage.setItem(notesKey, JSON.stringify({ ...all, [key]: value }))
}

export function priorPaperNote(sourceId, storage = localStorage) {
  const old = readLocal(oldKey, storage)
  return typeof old?.current?.paperNotes?.[sourceId] === 'string' ? old.current.paperNotes[sourceId] : ''
}

export function priorArchive(storage = localStorage) {
  const raw = storage.getItem(oldKey)
  if (!raw) return null
  const old = readLocal(oldKey, storage)
  if (!old || old.records?.length || old.current?.paperNotes && Object.keys(old.current.paperNotes).length
    || old.current?.notebook?.finalSubmission || old.current?.completed
    || old.current?.notebook?.analysis?.entries?.length
    || Object.values(old.current?.notebook?.sections || {}).some(section => section?.text)) return raw
  return null
}

export function operationGroups(run, storage = localStorage) {
  const saved = readLocal('flavoglycolab.course.v1.' + run.plan.runId, storage)?.course
  if (saved?.plan?.runId !== run.plan.runId || !Array.isArray(saved.groups)) return []
  return saved.groups.map(group => ({
    label: run.plan.groups.filter(sample => group.conditionIds?.includes(sample.conditionId)).map(sample => sample.sampleId).join('、') || group.key,
    entries: Array.isArray(group.session?.log) ? group.session.log.flatMap(entry => typeof entry?.text === 'string' ? [entry.text] : []) : [],
  })).filter(group => group.entries.length)
}

export function notebookReadings(run, comparison) {
  const choice = new Set(run.conclusion?.evidence || [])
  const compareChoice = new Set(comparison?.notes?.evidence || [])
  return (run.result?.samples || []).flatMap(sample => (sample.readings || []).filter(reading =>
    Number.isFinite(reading?.value) && reading.unit && reading.source).map(reading => {
    const key = readingKey(sample, reading)
    return { key, sampleId: sample.sampleId, metric: reading.metric, label: reading.label || reading.metric,
      time: reading.time, value: readingText(reading), source: reading.source,
      selected: choice.has(key) || compareChoice.has(run.plan.runId + '/' + key) }
  }))
}

export function reportSections(readings, comparisonAvailable) {
  const result = [{ id: 'results', label: '我的结果分析', prompt: '引用样品、指标和时点，说明这一结果支持什么判断。' }]
  if (readings.some(r => /nmr|hmbc|ms|mass/i.test(r.metric))) {
    result.push({ id: 'structure', label: '结构证据判读', prompt: '选取本页有记录的质谱或核磁证据，解释它分别支持的结构判断。' })
  }
  if (comparisonAvailable) result.push({ id: 'pairEvidence', label: '跨路线证据比较', prompt: '引用比较页中两条路线的证据，说明选择性、操作或后处理的差异。' })
  return readings.length ? result : []
}

export function foundationScore(run, operations, readings) {
  const groups = run.plan.groups || []
  const sampleIds = groups.map(sample => sample.sampleId)
  const rules = [
    { step: 7, label: '确认执行路线', max: 1, pass: Boolean(run.plan.routeId && run.plan.taskId), evidence: notebookRouteName(run.plan.routeId) },
    { step: 13, label: '为计划样品建立独立编号', max: 1, pass: sampleIds.length > 0 && sampleIds.every(Boolean) && new Set(sampleIds).size === sampleIds.length, evidence: sampleIds.join('、') },
    { step: 18, label: '完成计划组操作', max: 2, pass: groups.length > 0 && Boolean(run.result) && operations.length > 0, evidence: operations.map(group => group.label).join('、') },
    { step: 21, label: '完成方案规定的检测', max: 1, pass: Boolean(run.result?.methodId && run.result.methodId === run.plan.methodId && readings.length), evidence: run.result?.methodId || '' },
  ]
  return { total: rules.reduce((sum, item) => sum + (item.pass ? item.max : 0), 0), max: rules.reduce((sum, item) => sum + item.max, 0), rules }
}

export function latestSubmission(runId, storage = localStorage) {
  return readLocal(reportPrefix + runId, storage)
}

export function saveSubmission(runId, text, foundation, fields, storage = localStorage) {
  const prior = latestSubmission(runId, storage)
  if (prior?.text === text) return prior
  const document = { type: 'flavoglycolab.report.v1', runId, text, foundation, fields,
    version: (prior?.version || 0) + 1, submittedAt: new Date().toISOString() }
  const base = reportPrefix + runId
  storage.setItem(base + '.version.' + document.version, JSON.stringify(document))
  storage.setItem(base, JSON.stringify(document))
  return document
}

export function validateSubmission(document) {
  return document?.type === 'flavoglycolab.report.v1' && typeof document.runId === 'string'
    && document.runId.length > 0 && document.runId.length < 180
    && Number.isSafeInteger(document.version) && document.version > 0
    && typeof document.text === 'string' && document.text.trim() && document.text.length < 1200000
    && Array.isArray(document.fields) && document.fields.every(field => ['results', 'structure', 'pairEvidence'].includes(field))
    && Number.isFinite(Date.parse(document.submittedAt))
}

export function notebookRouteName(id) {
  const route = routeFor(id)
  return route ? `${route.code} ${route.name}` : id
}

export function downloadNotebookFile(filename, value, type) {
  const url = URL.createObjectURL(new Blob([value], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
