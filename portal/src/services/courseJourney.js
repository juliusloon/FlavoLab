import { operationRevisionFor } from '../../../platforms/lab3d-source/src/student/operationRevisions.ts'
import { comparisonReference } from './referenceAnswers.js'

/** 共享的路线与比较元数据；数值实验结果存于 3D 目录。 */
export const ROUTES = [
  {
    id: 'r1-a',
    code: 'R1',
    name: '化学糖基化',
    family: '化学路线',
    material: '槲皮素',
    change: '保护、糖基化和脱保护',
    principle: '通过羟基保护与后续反应安排，制备并鉴定目标糖苷。连接位置以结构证据判断。',
  },
  {
    id: 'r1-b',
    code: 'R2',
    name: '化学水解',
    family: '化学路线',
    material: '芦丁',
    change: '酸水解',
    principle: '目标是去除鼠李糖基并保留葡萄糖苷结构，同时检测进一步水解的情况。',
  },
  {
    id: 'r2',
    code: 'R3',
    name: '双酶糖基化',
    family: '生物催化',
    material: '槲皮素',
    change: '糖基转移与供体再生',
    principle: 'AtUGT78D2 催化糖基转移，GmSUS 参与 UDP-葡萄糖再生体系。',
  },
  {
    id: 'r2-extension',
    code: 'R3 拓展',
    name: '工程菌全细胞转化',
    family: '生物催化拓展',
    material: '槲皮素',
    change: '培养、投料与全细胞转化',
    principle: '采用 Niu 2024 的枯草芽孢杆菌体系，在规定培养与投料条件下比较目标产物和剩余底物。',
  },
  {
    id: 'r3',
    code: 'R4',
    name: '单酶水解',
    family: '生物催化',
    material: '芦丁',
    change: 'α-L-鼠李糖苷酶水解',
    principle: '以 α-L-鼠李糖苷酶催化芦丁水解，按规定时点取样和检测。',
  },
]

export const COMPARISONS = [
  {
    id: 'glycosylation',
    title: '从槲皮素出发：比较化学糖基化与双酶糖基化',
    routes: ['r1-a', 'r2'],
    focus: '比较目标结构的证据、保护与脱保护需求，以及各自条件下的产物获得情况。',
  },
  {
    id: 'hydrolysis',
    title: '从芦丁出发：比较化学水解与单酶水解',
    routes: ['r1-b', 'r3'],
    focus: '比较目标糖苷的保留、进一步水解的证据、反应条件和所需时间。',
  },
  {
    id: 'biocatalysis',
    title: '拓展：比较双酶体系与工程菌转化',
    routes: ['r2', 'r2-extension'],
    focus: '比较供体来源、投料与处理方式；分别说明产物浓度、残余底物和时间。',
  },
]

export const routeFor = id => ROUTES.find(r => r.id === id)

let catalogRequest
export function loadCourseCatalog() {
  if (!catalogRequest) {
    catalogRequest = fetch('/lab3d/course-catalog.json').then(async response => {
      if (!response.ok) throw Error('实验目录暂时无法加载，请稍后重试。')
      const catalog = await response.json()
      if (!Array.isArray(catalog.tasks) || !Array.isArray(catalog.routes) || !catalog.studentInvestigations) {
        throw Error('实验目录不完整。')
      }
      return catalog
    }).catch(error => {
      catalogRequest = null
      throw error
    })
  }
  return catalogRequest
}

export const COURSE_TUTOR_SUGGESTION = '如何理解当前环节的实验依据？'
export const INTRO_TITLES = ['认识目标分子', '了解合成难点', '制备路线总览']
const PREFIX = 'flavoglycolab.course.host.v1.'
const JOURNEY = 'flavoglycolab.journey.v2'
const uuid = () => globalThis.crypto?.randomUUID?.() || ('run-' + Date.now() + '-' + Math.random().toString(36).slice(2))

export function records(storage = localStorage) {
  const items = []
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i)
    if (!k?.startsWith(PREFIX)) continue
    try {
      const r = JSON.parse(storage.getItem(k))
      if (r?.plan?.runId && routeFor(r.plan.routeId)) items.push(r)
    } catch {
      /* 损坏条目不得遮蔽其余记录 */
    }
  }
  return items.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))
}

export function readRun(id, storage = localStorage) {
  try {
    const r = JSON.parse(storage.getItem(PREFIX + id) || 'null')
    return r?.plan?.runId === id ? r : null
  } catch {
    return null
  }
}

export function writeRun(record, storage = localStorage) {
  if (!record?.plan?.runId) throw Error('实验编号缺失，未保存。')
  const next = { ...record, updatedAt: new Date().toISOString() }
  storage.setItem(PREFIX + record.plan.runId, JSON.stringify(next))
  try {
    storage.setItem('flavoglycolab.course.host.latest', record.plan.runId)
  } catch {
    /* 主记录已持久化，latest 指针写入失败可忽略 */
  }
  return next
}

export function readJourney(storage = localStorage) {
  try {
    const v = JSON.parse(storage.getItem(JOURNEY) || 'null')
    if (v?.version === 2 && Array.isArray(v.tasks)) return v
  } catch {}
  return { version: 2, tasks: [] }
}

export function saveJourney(value, storage = localStorage) {
  storage.setItem(JOURNEY, JSON.stringify(value))
}

export function createComparison(kind, storage = localStorage) {
  const definition = COMPARISONS.find(c => c.id === kind)
  if (!definition) throw Error('请选择已有的路线比较。')
  const state = readJourney(storage)
  const task = {
    id: uuid(),
    kind,
    runIds: [],
    createdAt: new Date().toISOString(),
    notes: { ...comparisonReference(kind), conclusion: '' },
  }
  state.tasks.unshift(task)
  saveJourney(state, storage)
  return task
}

export function comparisonById(id, storage = localStorage) {
  return readJourney(storage).tasks.find(t => t.id === id)
}

export function updateComparison(id, patch, storage = localStorage) {
  const state = readJourney(storage)
  const task = state.tasks.find(t => t.id === id)
  if (!task) throw Error('本次比较任务不存在。')
  Object.assign(task, patch, { updatedAt: new Date().toISOString() })
  saveJourney(state, storage)
  return task
}

export function attachRun(id, runId, storage = localStorage) {
  if (!id) return
  const task = comparisonById(id, storage)
  if (!task) throw Error('本次比较任务不存在。')
  updateComparison(id, { runIds: [...new Set([...task.runIds, runId])] }, storage)
}

export function tasksFor(catalog, routeId) {
  return catalog.tasks
    .filter(t => t.route === routeId && Object.hasOwn(catalog.studentInvestigations, t.id))
    .map(t => {
      const ids = catalog.studentInvestigations[t.id]
      return { ...t, groups: ids ? t.groups.filter(g => ids.includes(g.id)) : t.groups }
    })
}

export function compatiblePlan(catalog, plan) {
  return Boolean(
    plan &&
    ([catalog.catalogVersion, ...(catalog.compatibleCatalogVersions || [])]).includes(plan.catalogVersion) &&
    !(plan.catalogVersion === 'course-3' && plan.taskId === 'r1-a-map-standard')
  )
}

export function currentStandard(record, catalog) {
  const p = record?.plan
  const r = record?.result
  if (!p || !r || p.mode !== 'standard' || (p.routeId === 'r1-a' && p.taskId !== 'r1-a-map-standard')) return false
  if (catalog && (!compatiblePlan(catalog, p) || !Object.hasOwn(catalog.studentInvestigations, p.taskId))) return false
  const minimum = operationRevisionFor(p.taskId)
  return (p.operationRevision ?? 0) >= minimum && (r.operationRevision ?? 0) >= minimum
}

export function standardFor(catalog, routeId, storage = localStorage) {
  return records(storage).find(r => r.plan.routeId === routeId && currentStandard(r, catalog))
}

export function createPlan(catalog, taskId, ids, representative, comparison, storage = localStorage) {
  const task = catalog.tasks.find(t => t.id === taskId)
  if (!task || !Object.hasOwn(catalog.studentInvestigations, task.id)) throw Error('这项任务尚未开放。')
  const allowed = tasksFor(catalog, task.route).find(t => t.id === task.id)
  const selected = allowed.groups.filter(g => ids.includes(g.id))
  if (selected.length !== new Set(ids).size || selected.length !== ids.length || !selected.length) throw Error('请重新选择有效实验组。')
  if (task.mode === 'standard' && (selected.length !== 1 || selected[0].id !== task.groups[0].id)) throw Error('标准实验请使用指定配方。')
  if (task.mode === 'explore' && !standardFor(catalog, task.route, storage)) throw Error('先完成本路线标准实验，再从变化步骤开展探究。')
  if (task.mode === 'explore' && task.id !== 'r3-time' && selected.length < 2) throw Error('请选择至少两组进行比较。')
  if (!selected.some(g => g.id === representative)) throw Error('请选择手动操作组。')
  const groups = selected.map((g, i) => ({ conditionId: g.id, sampleId: 'B' + String(i + 1).padStart(2, '0') }))
  const pair = comparison && COMPARISONS.find(c => c.id === comparison.kind && c.routes.includes(task.route))
  if (comparison && !pair) throw Error('这条路线不属于当前比较任务。')
  if (comparison && task.mode === 'explore') {
    const linked = records(storage).filter(r => comparison.runIds.includes(r.plan.runId))
    if (!pair.routes.every(id => linked.some(r => r.plan.routeId === id && currentStandard(r, catalog)))) throw Error('先完成本次比较的两条标准实验，再深入路线内探究。')
  }
  const firstReading = task.groups[0].readings[0]
  return {
    runId: uuid(),
    routeId: task.route,
    taskId: task.id,
    mode: task.mode,
    catalogVersion: catalog.catalogVersion,
    ...(task.operationRevision ? { operationRevision: task.operationRevision } : {}),
    groups,
    representativeSampleId: groups.find(g => g.conditionId === representative).sampleId,
    methodId: task.methodId,
    samplingPlanId: task.samplingPlanId,
    goal: { metric: firstReading.metric },
    ...(pair ? { context: { comparisonId: pair.id, inquiryId: comparison.id } } : {}),
  }
}

export function validateResult(plan, result, catalog) {
  const task = catalog.tasks.find(t => t.id === plan.taskId)
  if (!task || (plan.operationRevision ?? 0) !== (result?.operationRevision ?? 0) || result?.catalogVersion !== plan.catalogVersion || result.routeId !== plan.routeId || result.taskId !== plan.taskId ||
    result.methodId !== plan.methodId || result.samplingPlanId !== plan.samplingPlanId || typeof result.completionId !== 'string') throw Error('结果与本次实验方案不一致，未覆盖原记录。')
  if (!Array.isArray(result.samples) || result.samples.length !== plan.groups.length || new Set(result.samples.map(s => s.sampleId)).size !== plan.groups.length) throw Error('返回的样品数量或编号不一致。')
  for (const expected of plan.groups) {
    const sample = result.samples.find(s => s.sampleId === expected.sampleId)
    const group = task.groups.find(g => g.id === expected.conditionId)
    if (!sample || sample.conditionId !== expected.conditionId || !Array.isArray(sample.readings) || sample.readings.length !== group.readings.length) throw Error('返回的样品条件或读数不完整。')
    const keys = new Set()
    for (const r of sample.readings) {
      const key = r.metric + ':' + (r.time ?? '')
      if (keys.has(key) || !Number.isFinite(r.value) || !['reported', 'read-from-figure'].includes(r.precision) || typeof r.source !== 'string' ||
        !group.readings.some(x => x.metric === r.metric && x.unit === r.unit && (x.time ?? null) === (r.time ?? null))) throw Error('读数、单位或取样时点与登记方法不一致。')
      keys.add(key)
    }
  }
  return result
}

export function resultColumns(result) {
  return [...new Map(result.samples.flatMap(s => s.readings).map(r => [r.metric + ':' + (r.time ?? ''), { key: r.metric + ':' + (r.time ?? ''), metric: r.metric, time: r.time, label: r.label, unit: r.unit }])).values()]
}

export function readingText(r) {
  return r ? (r.precision === 'read-from-figure' ? '约 ' : '') + r.value + ' ' + r.unit : '未提供'
}

export function readingKey(sample, r) {
  return sample.sampleId + ':' + r.metric + ':' + (r.time ?? '')
}

export function readingMatches(r, c) {
  return r.metric === c.metric && (r.time ?? null) === (c.time ?? null)
}

export function assetUrl(asset) {
  return typeof asset === 'string' && /^(reference-figures|molecules)\/[A-Za-z0-9_\u4e00-\u9fff .’′-]+\.(png|svg|jpg)$/i.test(asset) ? '/lab3d/' + asset : ''
}

export function resultAdvice(taskId) {
  if (taskId === 'r1-a-map-standard') return '结合中间体 HMBC 与终产物 NMR、ESI-MS 判断目标结构；54% 与 86% 分别属于对应步骤，不是全路线总收率。比较化学法与酶法如何控制选择性。'
  if (taskId.startsWith('r1-a')) return '先用结构证据判断是否得到目标糖苷，再说明各步分离的收率与损失。不同连接位置的产物不按收率直接推荐。'
  if (taskId.startsWith('r1-b')) return '同时观察异槲皮素与槲皮素得率，说明目标糖苷保留与进一步水解的取舍。'
  if (taskId === 'r2-dose') return '比较同一取样时刻的产物浓度与 GmSUS 用量；标准条件是参照，不要求各指标都最高。'
  if (taskId.startsWith('r2-extension')) return '同时比较产物和剩余槲皮素；摩尔占比沿用原文口径，不当作分离收率。'
  if (taskId.startsWith('r3')) return '比较 60 与 240 min 的产物增量和增加的反应时间；已有时间点可直接分析，无需重新配液。'
  return '结合本次条件、取样时间与数据说明结论，不把独立系列拼接成未经验证的新配方。'
}
