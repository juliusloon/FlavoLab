import { routeById } from './routes.ts'
import { stageProgress } from './evidence.ts'
import type { RouteId, RouteSession } from './types.ts'

// 嵌入模式：?embed=1&route=R1&session=<运行ID>&returnLabel=<台内返回按钮文案>
// 与宿主页（教学平台）通过 postMessage 交互，协议 messageVersion 2（v2 仅新增可选字段，旧宿主可忽略）。
// 访客→宿主：fgl:ready / fgl:progress / fgl:complete / fgl:error / fgl:zone / fgl:exit；宿主→访客：fgl:start / fgl:reset（source 'fgl-host'）。
// fgl:zone 在学生切换配液区／反应区／分析区时上报，宿主据此联动教学面板（如分析区滑出结果面板）。
// fgl:exit 在学生点击台内返回按钮时上报，宿主负责把页面带回实验总览（TASK-083 新增可选消息，协议版本不变）。
export interface EmbedConfig { enabled: boolean; route: RouteId | null; sessionId: string; returnLabel: string }

export function parseEmbedConfig(search: string): EmbedConfig {
  const params = new URLSearchParams(search)
  const p = params.get('route')
  const route: RouteId | null = p === 'R1' || p === 'R2' || p === 'R3' ? p : null
  return { enabled: params.get('embed') === '1', route, sessionId: (params.get('session') ?? '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64), returnLabel: (params.get('returnLabel') ?? '').replace(/[<>&"]/g, '').slice(0, 24) || '保存并返回' }
}

interface EmbedHooks {
  getActive(): RouteId
  getSession(): RouteSession
  setRoute(id: RouteId): void
  resetRoute(id: RouteId): void
  start(): void
}

function plannedMinutes(sample: string): number | null {
  const m = /(\d+)\s*(min|h)\b/.exec(sample)
  if (!m) return null
  return Number(m[1]) * (m[2] === 'h' ? 60 : 1)
}

export function createEmbedBridge(config: EmbedConfig, hooks: EmbedHooks): { notify(): void; fail(message: string): void; zone(name: string): void; exit(): void } | null {
  if (!config.enabled) return null
  const target = document.referrer ? new URL(document.referrer).origin : '*'
  const post = (type: string, payload: Record<string, unknown>) => {
    if (window.parent === window) return
    window.parent.postMessage({ source: 'fgl-lab3d', version: 2, type, ...payload }, target)
  }
  let completeSent = false
  let lastProgress = ''
  window.addEventListener('error', event => post('fgl:error', { route: hooks.getActive(), workflow: String(event.message || '未知错误') }))
  window.addEventListener('unhandledrejection', event => post('fgl:error', { route: hooks.getActive(), workflow: String(event.reason ?? '未知错误') }))
  window.addEventListener('message', event => {
    const data = event.data as { source?: string; type?: string; route?: string } | null
    if (!data || data.source !== 'fgl-host') return
    const route: RouteId | null = data.route === 'R1' || data.route === 'R2' || data.route === 'R3' ? data.route : null
    if (data.type === 'fgl:start') {
      if (route && route !== hooks.getActive()) hooks.setRoute(route)
      hooks.start()
    } else if (data.type === 'fgl:reset') {
      hooks.resetRoute(route ?? hooks.getActive())
      completeSent = false
    }
  })
  const notify = () => {
    const active = hooks.getActive(), session = hooks.getSession(), route = routeById(active)
    const step = route.steps[Math.min(session.stepIndex, route.steps.length - 1)]
    const stage = stageProgress(active, step.id)
    const payload = { route: active, stepIndex: session.stepIndex, totalSteps: route.steps.length, started: session.started, complete: session.complete, stepTitle: step.title, stage: stage.title, stageIndex: stage.index, stageTotal: stage.total }
    const key = JSON.stringify(payload)
    if (key !== lastProgress) { lastProgress = key; post('fgl:progress', payload) }
    if (session.complete && !completeSent) {
      completeSent = true
      // TASK-086：样品携带 HPLC 仿真结果（route.hplc.results 登记的文献标定值）过桥到宿主。
      // 新增 simulated 字段为可选扩展，旧宿主按既有字段读取、直接忽略，协议版本升为 2。
      const method = { instrument: route.hplc.instrument, column: route.hplc.column, calibration: route.hplc.calibration }
      post('fgl:complete', { route: active, finishedAt: new Date().toISOString(), samples: route.hplc.results.map(r => ({ id: r.sample, group: route.id, plannedTime: plannedMinutes(r.sample), simulated: { peaks: r.peaks.map(p => ({ analyte: p.analyte, retentionMin: p.retentionMin, area: p.area })), productConcentrationMm: r.productConcentrationMm, productConcentrationGL: r.productConcentrationGL ?? null, conversionPercent: r.conversionPercent, residualSubstrateGL: r.residualSubstrateGL ?? null, yieldPercent: r.yieldPercent ?? null, evidenceLabel: r.evidenceLabel ?? '', method } })), log: session.log.map(e => e.text) })
    }
  }
  const fail = (message: string) => post('fgl:error', { route: hooks.getActive(), workflow: message })
  const zone = (name: string) => post('fgl:zone', { route: hooks.getActive(), zone: name })
  const exit = () => post('fgl:exit', { route: hooks.getActive() })
  queueMicrotask(() => post('fgl:ready', { route: hooks.getActive(), routes: ['R1', 'R2', 'R3'] }))
  return { notify, fail, zone, exit }
}
