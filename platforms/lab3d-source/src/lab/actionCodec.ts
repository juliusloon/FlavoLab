import {parseTeachingPlan} from './teachingPlan.ts'
import { decodeInteractionAction } from './interactionProtocol.ts'
import type { ActionEnvelope, GroupPreparation, LabAction, RouteMode, RunPhase } from './types.ts'
import { routeModes, runPhases } from './stateMachine.ts'
import { parseTimelineEvents } from './timeline.ts'
import { decodeSampleAction } from './sampleStore.ts'
import { decodeAnalysisAction } from './analysisStore.ts'

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
function isRoute(value: unknown): value is RouteMode {
  return typeof value === 'string' && routeModes.some(route => route === value)
}
function isPhase(value: unknown): value is RunPhase {
  return typeof value === 'string' && runPhases.some(phase => phase === value)
}
function preparation(value: unknown): GroupPreparation | null {
  if (!record(value)) return null
  const { containerReady, substratePresent, conditionsConfigured, enzymePresent, cellsPresent } = value
  if (typeof containerReady !== 'boolean' || typeof substratePresent !== 'boolean' ||
      typeof conditionsConfigured !== 'boolean' || typeof enzymePresent !== 'boolean' ||
      typeof cellsPresent !== 'boolean') return null
  return { containerReady, substratePresent, conditionsConfigured, enzymePresent, cellsPresent }
}

// Convert untrusted payloads to a closed discriminated union before touching state.
export function decodeLabAction(action: ActionEnvelope): LabAction | null {
  if (!record(action) || typeof action.type !== 'string' || typeof action.id !== 'string' || !action.id.trim() ||
      typeof action.runId !== 'string' || !action.runId.trim() ||
      !Number.isSafeInteger(action.expectedRevision) || action.expectedRevision < 0 ||
      !record(action.payload)) return null
  const { id, runId, expectedRevision, payload } = action
  const base = { id, runId, expectedRevision }
  if (action.type.startsWith('analysis.') || action.type.startsWith('calibration.')) return decodeAnalysisAction(action)
  if (action.type.startsWith('sample.')) return decodeSampleAction(action)
  if(action.type.startsWith('interaction.'))return decodeInteractionAction(action)
  switch (action.type) {
    case 'run.create':
      return isRoute(payload.routeMode) &&
        (payload.dataKind === undefined || payload.dataKind === 'nominal' || payload.dataKind === 'teaching_fixture')
        ? { ...base, type: 'run.create', payload: { routeMode: payload.routeMode, dataKind: payload.dataKind ?? 'nominal' } } : null
    case 'sop.enroll':
      return payload.version === 1 ? { ...base, type: 'sop.enroll', payload: { version: 1 } } : null
    case 'sop.dmso':
      return typeof payload.groupId === 'string' && (payload.percent === 5 || payload.percent === 0.5) && typeof payload.basis === 'string' && payload.basis.trim().length > 0 && payload.basis.length <= 1000
        ? { ...base, type: 'sop.dmso', payload: { groupId: payload.groupId, percent: payload.percent, basis: payload.basis.trim() } } : null
    case 'sop.inoculation':
      return typeof payload.groupId === 'string' && typeof payload.strainId === 'string' && payload.strainId.trim().length > 0 && typeof payload.reference === 'string' && payload.reference.trim().length > 0 && payload.reference.length <= 1000
        ? { ...base, type: 'sop.inoculation', payload: { groupId: payload.groupId, strainId: payload.strainId.trim(), reference: payload.reference.trim() } } : null
    case 'sop.conditions':
      return typeof payload.groupId === 'string' && typeof payload.temperatureC === 'number' && Number.isFinite(payload.temperatureC) &&
        (payload.ph === null || typeof payload.ph === 'number' && Number.isFinite(payload.ph)) && typeof payload.equipmentPlaced === 'boolean' && typeof payload.note === 'string' && payload.note.length <= 1000 && (payload.agitationRpm===undefined||payload.agitationRpm===null||typeof payload.agitationRpm==='number'&&Number.isFinite(payload.agitationRpm))
        ? { ...base, type: 'sop.conditions', payload: { groupId: payload.groupId, temperatureC: payload.temperatureC, ph: payload.ph, equipmentPlaced: payload.equipmentPlaced, note: payload.note.trim(),...(payload.agitationRpm===undefined?{}:{agitationRpm:payload.agitationRpm as number|null}) } } : null
    case 'run.reset':
      return Object.keys(payload).length === 0 ? { ...base, type: 'run.reset', payload: {} } : null
    case 'run.transition':
      return isPhase(payload.nextPhase)
        ? { ...base, type: 'run.transition', payload: { nextPhase: payload.nextPhase } } : null
    case 'ledger.configure': {
      const { groupId, capacityUl, maxWorkingVolumeUl, targetVolumeUl, dmsoBudgetUl, minTransferUl, maxTransferUl } = payload
      return typeof groupId === 'string' &&
        [capacityUl, maxWorkingVolumeUl, targetVolumeUl, minTransferUl, maxTransferUl].every(n => typeof n === 'number') &&
        (dmsoBudgetUl === null || typeof dmsoBudgetUl === 'number')
        ? { ...base, type: 'ledger.configure', payload: {
          groupId, capacityUl: capacityUl as number, maxWorkingVolumeUl: maxWorkingVolumeUl as number,
          targetVolumeUl: targetVolumeUl as number, dmsoBudgetUl, minTransferUl: minTransferUl as number,
          maxTransferUl: maxTransferUl as number,
        } } : null
    }
    case 'ledger.add': {
      const { containerId, lotId, volumeUl, expectedLedgerRevision, expectedStockVolumeUl } = payload
      return typeof containerId === 'string' && typeof lotId === 'string' && typeof volumeUl === 'number' &&
        typeof expectedLedgerRevision === 'number' && Number.isSafeInteger(expectedLedgerRevision) &&
        (expectedStockVolumeUl === null || typeof expectedStockVolumeUl === 'number') && (payload.aspirationOperationId===undefined||typeof payload.aspirationOperationId==='string'&&payload.aspirationOperationId.length>0)
        ? { ...base, type: 'ledger.add', payload: { containerId, lotId, volumeUl, expectedLedgerRevision, expectedStockVolumeUl,...(payload.aspirationOperationId===undefined?{}:{aspirationOperationId:payload.aspirationOperationId as string}) } } : null
    }
    case 'ledger.mix':
      return typeof payload.containerId === 'string'
        ? { ...base, type: 'ledger.mix', payload: { containerId: payload.containerId } } : null
    case 'timeline.plan': {
      const events = parseTimelineEvents(payload.events, runId)
      const teachingPlan=payload.teachingPlan===undefined?undefined:parseTeachingPlan(payload.teachingPlan)
      if(teachingPlan===null)return null
      return events && (payload.pausePolicy === 'pause_on_due' || payload.pausePolicy === 'continuous')
        ? { ...base, type: 'timeline.plan', payload: { events, pausePolicy: payload.pausePolicy,...(teachingPlan?{teachingPlan}:{}) } } : null
    }
    case 'timeline.control':
      return ['pause', 'resume', 'jump', 'speed'].includes(String(payload.command)) &&
        (payload.speed === undefined || typeof payload.speed === 'number') &&
        (payload.reason === undefined || typeof payload.reason === 'string')
        ? { ...base, type: 'timeline.control', payload: {
          command: payload.command as 'pause' | 'resume' | 'jump' | 'speed',
          speed: payload.speed as number | undefined, reason: payload.reason as string | undefined,
        } } : null
    case 'timeline.begin':
    case 'timeline.execute':
      return typeof payload.eventId === 'string' && typeof payload.planVersion === 'number' && Number.isSafeInteger(payload.planVersion)
        ? { ...base, type: action.type, payload: { eventId: payload.eventId, planVersion: payload.planVersion } } : null
    case 'timeline.skip':
      return typeof payload.eventId === 'string' && typeof payload.reason === 'string'
        ? { ...base, type: 'timeline.skip', payload: { eventId: payload.eventId, reason: payload.reason } } : null
    case 'group.prepare': {
      const parsed = preparation(payload.preparation)
      return typeof payload.groupId === 'string' && parsed
        ? { ...base, type: 'group.prepare', payload: { groupId: payload.groupId, preparation: parsed } } : null
    }
    default: return null
  }
}
