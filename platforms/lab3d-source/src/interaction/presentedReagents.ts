import type { DeepReadonly, LabSnapshot, ReagentLot } from '../lab/types.ts'
import { selectableLots, rolesForLot } from '../lab/sop.ts'
import { getSopDefinition } from '../lab/sopDefinitions.ts'
export function presentedReagentLots(snapshot:DeepReadonly<LabSnapshot>,runId:string):DeepReadonly<ReagentLot>[]{
  const run=snapshot.runs.find(r=>r.id===runId)
  if(!run)return[]
  const required=new Set([...getSopDefinition(run.routeMode).requirements.map(r=>r.role),'water',...(run.routeMode==='R2_hydrolysis'?['dmso']:[])])
  const planned=new Set(snapshot.timelineEvents.filter(e=>e.runId===runId&&!['completed','skipped','missed'].includes(e.status)).map(e=>e.actionSpecification.lotId))
  return selectableLots(snapshot,runId).filter(lot=>{
    if(planned.has(lot.id))return true
    // R1 receives DMSO with quercetin stock, not a second unused DMSO bottle.
    return rolesForLot(lot).some(role=>required.has(role))
  })
}
