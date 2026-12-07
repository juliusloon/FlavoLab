import { synthesisPlan } from './chemistry.ts'
import { createRouteSession, currentStep } from './session.ts'
import { instruction, physical, dispatchPhysical, tickPhysical, currentField } from './direct.ts'
import { toolSpecs } from './volume.ts'
import type { RouteId, RouteSession } from './types.ts'

export function prepareInspectionAnswers(session: RouteSession): void {
  const step = currentStep(session)
  if (instruction(session).source === 'chem:temperature') {
    physical(session).fields['chem:temperature'] = 180
  }
  const fields = step.kind === 'settings' || step.kind === 'hplc' ? step.fields : []
  for (const field of fields) session.settingText[field.key] = String(field.expected)
  if (instruction(session).source === 'sep-keep') {
    session.settingText.phase = synthesisPlan(session.planId).position === '7-O' ? 'lower' : 'upper'
  }
  if (instruction(session).source === 'a-prediction') {
    session.settingText.prediction = '尚不能判断'
  }
  if (instruction(session).source === 'a-identity') {
    Object.assign(session.settingText, {
      position: synthesisPlan(session.planId).position,
      anomer: 'β',
      ion: synthesisPlan(session.planId).mass
    })
  }
}

/** 在隔离副本上重放同一套仪器与样品操作。 */
export function advanceProcedure(original: RouteSession, until: (session: RouteSession) => boolean): RouteSession {
  const session = structuredClone(original)
  let guard = 0
  while (!until(session) && !session.complete && guard++ < 1500) {
    const want = instruction(session), step = currentStep(session), state = physical(session)
    if (want.kind === 'adjust') {
      let delta = 0
      if (step.kind === 'transfer') {
        const multiplier = toolSpecs[session.selectedTool].micro ? 1 : 1000
        delta = step.expectedUl - Number(session.volumeText || 0) * multiplier
      } else if (want.source === 'spatula' && step.kind === 'mass') {
        delta = step.expectedG - Number(session.massText || 0)
      } else {
        const field = currentField(session)
        const defaults: Record<string, number> = {
          'chem:temperature': 180,
          'quench:temperature': 100,
          'quench:duration': 30,
          'centrifuge:rcf': 12000,
          'centrifuge:duration': 5
        }
        delta = (field?.expected ?? defaults[want.source] ?? 0) - (state.fields[field?.key ?? want.source] ?? 0)
      }
      if (!dispatchPhysical(session, {kind: 'adjust', source: want.source, delta}, 1000) ||
          !dispatchPhysical(session, {kind: 'tap', source: want.source}, 1000)) {
        throw new Error('无法准备步骤：' + want.text)
      }
    } else {
      prepareInspectionAnswers(session)
      if (!dispatchPhysical(session, {kind: want.kind, source: want.source, target: want.target}, 1000)) {
        throw new Error('无法准备步骤：' + want.text + '；' + session.message)
      }
    }
    tickPhysical(session, Math.max(10000, state.busyUntil))
    if (session.messageKind === 'error') throw new Error(session.message)
  }
  if (!until(session)) throw new Error('无法继续实验，请查看当前样品和操作。')
  return session
}

export function buildInspectionSnapshot(routeId: RouteId, stepIndex: number, options: Pick<RouteSession, 'planId'|'caseIds'> = {}): RouteSession {
  const initial = Object.assign(createRouteSession(routeId), options)
  const session = advanceProcedure(initial, draft => draft.started && draft.stepIndex === stepIndex)
  session.log.push({kind:'info' as 'action',text:'开发检查快照：由测试流程准备，不属于学生实验记录'})
  return session
}
