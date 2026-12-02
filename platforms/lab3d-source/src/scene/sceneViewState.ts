import { manipulationState } from '../lab/interactionProtocol.ts'
import type { DeepReadonly, LabSnapshot, WorkbenchContext } from '../lab/types.ts'

// Device animation follows accepted business facts, never model visibility.
export function deriveDeviceState(snapshot:DeepReadonly<LabSnapshot>,context:WorkbenchContext){
  const run=snapshot.runs.find(r=>r.id===context.runId)
  const own=snapshot.operationHistory.filter(o=>o.action.runId===context.runId&&o.result.accepted)
  const reset=own.findLastIndex(o=>o.action.type==='run.reset')
  const conditions=own.slice(reset+1).findLast(o=>{
    const p=o.action.payload
    return o.action.type==='sop.conditions'&&typeof p==='object'&&p!==null&&'groupId' in p&&p.groupId===context.groupId
  })?.action.payload
  const p=typeof conditions==='object'&&conditions!==null?conditions as Readonly<Record<string,unknown>>:null
  const placed=p?.equipmentPlaced===true||manipulationState(snapshot,context).placed
  return{placed,running:placed&&run?.phase==='running'&&snapshot.clocks.some(c=>c.runId===run.id&&c.status==='running'),
    setpointC:typeof p?.temperatureC==='number'&&Number.isFinite(p.temperatureC)?p.temperatureC:null}
}
