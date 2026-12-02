import { currentStep } from './session.ts'
import { physical } from './direct.ts'
import { advanceProcedure } from './inspect.ts'
import type { Task } from './courseCatalog.ts'
import type { RouteSession } from './types.ts'

/** Entry is an operation, never an inferred combination of independent datasets. */
export function explorationEntry(task:Task,_planId?:string):string {
  if(task.id==='r1-a-compare')return 'chem-a-protect'
  const entries:Record<string,string>={
    'r1-a-compare':'chem-a-protect','r1-b-acids':'chem-b-prime',
    'r2-donor':'r1-udp','r2-synthase':'r1-sus','r2-dose':'r1-sus','r2-ugt':'r1-ugt',
    'r2-temperature':'r1-conditions','r2-buffer':'r1-buffer','r2-solvent':'r1-dmso-variation','r2-substrate':'r1-quercetin',
    'r2-fed':'fed-setup',
    'r2-extension-strains':'r3-inoculum','r2-extension-strain-pair':'r3-inoculum','r2-extension-feed':'r3-feed',
    'r3-time':'r2-sample60','r3-scope':'study:prepare','r3-zhang-ph':'study:prepare','r3-zhang-temp':'study:prepare',
  }
  return entries[task.id]??''
}
export function detectionEntry(session:RouteSession):string {
  return session.routeId==='chem-synthesis'?'chem-a-nmr':
    session.routeId==='chem-acid'?'chem-b-lc-glycosides':
    session.planId?.startsWith('zhang-')||session.planId?.startsWith('scope-')?'study:run':
    session.routeId==='R1'?'r1-hplc':session.routeId==='R3'?'r3-hplc':'r2-hplc'
}
export function readyForDetection(session:RouteSession):boolean {
  return session.complete||currentStep(session).kind==='report'||
    session.stepIndex>=sessionSteps(session).findIndex(step=>step.id===detectionEntry(session))
}
import { routeById } from './routes.ts'
const sessionSteps=(session:RouteSession)=>routeById(session.routeId,session.planId).steps
export function batchAdvance(session:RouteSession,until:(s:RouteSession)=>boolean):RouteSession {
  const before=physical(session).events.length
  const next=advanceProcedure(session,until)
  physical(next).events.slice(before).forEach(event=>{event.method='batch'})
  return next
}
/** The common treatment follows the representative action, including action cursor.
 * Every peer uses its own volumes, reagents and condition-specific instruction. */
export function followPreparation(peer:RouteSession,representative:RouteSession):RouteSession {
  if(readyForDetection(peer))return peer
  const step=currentStep(representative),steps=sessionSteps(peer),target=steps.findIndex(item=>item.id===step.id)
  if(target<0||peer.stepIndex>target)return peer
  const rp=physical(representative)
  const passed=(draft:RouteSession)=>{
    if(draft.stepIndex>target||readyForDetection(draft))return true
    if(draft.stepIndex!==target)return false
    return draft.actionIndex>representative.actionIndex||
      draft.actionIndex===representative.actionIndex&&physical(draft).cursor>=rp.cursor&&
      (step.kind!=='transfer'||draft.repetition>=representative.repetition)
  }
  if(passed(peer))return peer
  return batchAdvance(peer,passed)
}
