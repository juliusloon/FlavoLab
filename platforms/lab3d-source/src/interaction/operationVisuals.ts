import type {DeepReadonly,LabSnapshot,WorkbenchContext} from '../lab/types.ts'
import type {AcceptedVisualReceipt} from '../scene/operationFeedback.ts'
import {lotLiquidColor,mixedTeachingColor,defaultLiquidColor} from './liquidPalette.ts'
import {createAdditionPresets} from './presets.ts'
const record=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==='object'&&!Array.isArray(value)
const positive=(value:unknown):value is number=>typeof value==='number'&&Number.isFinite(value)&&value>0
/** Only projects existing accepted operation facts; no guessed sample identity or quantities. */
export function operationVisuals(s:DeepReadonly<LabSnapshot>,ctx:WorkbenchContext,id:string):AcceptedVisualReceipt[]{
 const operation=s.operationHistory.find(o=>o.action.id===id&&o.action.runId===ctx.runId&&o.result.accepted)
 if(!operation)return[]
 const {type,payload}=operation.action;if(!record(payload))return[]
 const base={id,accepted:true as const,contextKey:ctx.runId+'|'+ctx.groupId}
 const container=(cid:unknown)=>s.containers.find(c=>c.id===cid&&c.runId===ctx.runId&&c.groupId===ctx.groupId)
 const lot=(lid:unknown)=>s.reagentLots.find(l=>l.id===lid)
 const transfer=(lid:unknown,amount:unknown,scale:number)=>positive(amount)&&positive(scale)?{lotId:typeof lid==='string'?lid:'',volumeUl:amount,scaleUl:scale,color:lotLiquidColor(lot(lid))}:undefined
 if(['interaction.aspirate','interaction.discard','ledger.add','ledger.mix'].includes(type)){
  const c=container(payload.containerId)
  if(!c&&payload.groupId!==ctx.groupId)return[]
  const scales=typeof payload.lotId==='string'?createAdditionPresets(s,ctx,payload.lotId,'receipt-scale').map(p=>p.volumeUl):[]
  return[{...base,kind:type==='interaction.discard'?'discard':type==='interaction.aspirate'?'aspirate':type==='ledger.mix'?'mix':'addition',targetId:'reaction',transfer:transfer(payload.lotId,payload.volumeUl,Math.max(0,...scales))}]
 }
 const sample=s.samples.find(v=>v.runId===ctx.runId&&v.groupId===ctx.groupId&&(v.id===payload.sampleId||v.collectionOperationId===id))
 if(['sample.quickCollect','sample.collect'].includes(type)&&sample&&positive(sample.collectedVolumeUl)){
  const source=container(sample.sourceContainerId),run=s.runs.find(r=>r.id===ctx.runId)
  const color=mixedTeachingColor((source?.transfers??[]).filter(t=>t.direction==='input').map(t=>({volumeUl:t.volumeUl,color:lotLiquidColor(lot(t.lotId))})),defaultLiquidColor(run?.routeMode??'R1_standard'))
  return[{...base,kind:'addition',pipette:false,targetId:'sample:'+sample.id,sourceId:'reaction',transfer:{lotId:'',volumeUl:sample.collectedVolumeUl,scaleUl:sample.capacityUl,color}}]
 }
 if(type==='sample.startQuench'&&sample)return[{...base,kind:positive(payload.methanolVolumeUl)?'addition':'process',pipette:false,targetId:positive(payload.methanolVolumeUl)?'sample:'+sample.id:'quench',transfer:transfer(payload.methanolLotId,payload.methanolVolumeUl,sample.capacityUl)}]
 if(type==='sample.process'&&sample){
  const step=s.sampleProcessingSteps.find(p=>p.operationId===id&&p.sampleId===sample.id)
  const amount=step?.parameters.solventVolumeUl,solvent=step?.parameters.solventId,stock=s.reagentLots.find(l=>l.solvents.some(v=>v.solventId===solvent))
  return[{...base,kind:positive(amount)?'addition':'process',pipette:false,targetId:'sample:'+sample.id,transfer:transfer(stock?.id,amount,sample.capacityUl)}]
 }
 if(type==='sop.inoculation'&&payload.groupId===ctx.groupId)return[{...base,kind:'inoculate',pipette:false,targetId:'inoculation'}]
 if(type==='timeline.execute'){
  const event=s.timelineEvents.find(e=>e.id===payload.eventId&&e.runId===ctx.runId&&e.status==='completed'&&e.executionOperationId===id)
  if(event&&['feed','enzyme_feed'].includes(event.type)&&container(event.targetId)){
   const t=transfer(event.actionSpecification.lotId,event.actionSpecification.volumeUl,container(event.targetId)!.capacityUl)
   return t?[{...base,kind:'addition',pipette:false,targetId:'reaction',transfer:t}]:[]
  }
  if(event?.type==='sample'){
   const collected=s.samples.find(v=>v.timelineEventId===event.id&&v.runId===ctx.runId&&v.groupId===ctx.groupId&&v.collectedAtMs!==null)
   if(collected&&positive(collected.collectedVolumeUl))return[{...base,kind:'addition',pipette:false,targetId:'sample:'+collected.id,transfer:{lotId:'',volumeUl:collected.collectedVolumeUl,scaleUl:collected.capacityUl,color:defaultLiquidColor(collected.routeMode)}}]
  }
 }
 return[]
}
