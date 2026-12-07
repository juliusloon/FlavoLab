import {migrateWorkflow} from './workflowMigration.ts'
import type { RouteSession } from './types.ts'
import { currentStep } from './session.ts'
type Snapshot=RouteSession & {physical?:unknown}
type Saved=RouteSession & {checkpoints?:Array<{step:string;state:Snapshot}>;legacyRecipeAudits?:unknown[]}
export function checkpoint(s:RouteSession):void {
 const saved=s as Saved,step=currentStep(s).id
 if(!s.started||s.complete)return
 const history=saved.checkpoints??=[]
 if(history.at(-1)?.step===step)return
 // 快照须剔除 checkpoints 自身，避免历史嵌套累积
 const {checkpoints:_,...state}=saved
 history.push({step,state:structuredClone(state)})
 if(history.length>50)history.shift()
}
export function recover(s:RouteSession,previous=false):boolean {
 const saved=s as Saved,history=saved.checkpoints
 if(!history?.length)return false
 if(previous&&history.length>1)history.pop()
 const legacyAudits=structuredClone(saved.legacyRecipeAudits??[])
 const snapshot=history.at(-1)!,audit=s.log.filter(x=>x.kind==='warning'),restored=structuredClone(snapshot.state)
 for (const key of Object.keys(saved)) {
  delete (saved as unknown as Record<string,unknown>)[key]
 }
 Object.assign(saved,restored,{checkpoints:history})
 migrateWorkflow(saved)
 if(legacyAudits.length){
  const merged=[...legacyAudits]
  const seen = new Set(merged.map(item => JSON.stringify(item)))
  for (const entry of saved.legacyRecipeAudits ?? []) {
   const key = JSON.stringify(entry)
   if (seen.has(key)) continue
   seen.add(key)
   merged.push(entry)
  }
  saved.legacyRecipeAudits=merged
 }
 for(const entry of audit)if(!saved.log.some(e=>e.text===entry.text))saved.log.push(entry)
 saved.log.push({kind:'warning',text:`教学回退：恢复至「${currentStep(saved).title}」开始；液量、容器、耗材和位置已同时恢复。`})
 saved.message='已恢复本步开始状态；纠错记录保留。'
 saved.messageKind='info'
 return true
}
