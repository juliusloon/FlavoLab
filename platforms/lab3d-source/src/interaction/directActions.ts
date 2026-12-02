import type {DeepReadonly,LabSnapshot,WorkbenchContext} from '../lab/types.ts'
import type {GuideState} from '../teaching/steps.ts'
import type {InSceneIntent,InSceneView} from './inSceneTypes.ts'
import {sampleDropActions} from './dropPolicy.ts'

/** Render-independent description of a clickable scene entity. */
export interface EntityDescription {name:string;use:string}

/**
 * The single outcome of clicking an instrument. 'chain' hands control to the
 * operation plan/orchestrator; 'execute' is one intent through the existing
 * in-scene session channel; 'info' only explains; 'select' selects.
 */
export type PrimaryAction =
 | {kind:'chain';label:string;selectFirst:string}
 | {kind:'execute';label:string;intent:InSceneIntent;selectFirst:string}
 | {kind:'info';title:string;body:string;selectFirst:string}
 | {kind:'select';selectFirst:string}

const DOSING_STEPS=['choose','volume','retrieve','aspirate','dispense']
const DEVICE_STEPS=['mix','place','reference','commit','audit','start']

/** Pure resolution. No dispatch, no Store mutation; execution stays in inSceneSession. */
export function resolvePrimaryAction(input:{
 snapshot:DeepReadonly<LabSnapshot>;context:WorkbenchContext;view:InSceneView;guide:GuideState
 entityId:string;describe(entityId:string):EntityDescription
}):PrimaryAction{
 const {snapshot,context,view,guide,entityId,describe}=input
 const selectFirst=entityId
 const command=(command:Extract<InSceneIntent,{kind:'command'}>['command'],extra:Partial<Extract<InSceneIntent,{kind:'command'}>>={}):InSceneIntent=>({kind:'command',command,...extra,contextKey:view.contextKey})
 const execute=(label:string,intent:InSceneIntent):PrimaryAction=>({kind:'execute',label,intent,selectFirst})
 const chain=(label:string):PrimaryAction=>({kind:'chain',label,selectFirst})
 const info=(id:string,extra=''):PrimaryAction=>{
  const d=describe(id),goal=guide.enabled&&guide.goalEntityId&&guide.goalEntityId!==id?describe(guide.goalEntityId):null
  return{kind:'info',title:d.name,body:(d.use?d.use+'。':'')+(extra||(goal?'当前步骤请操作：'+goal.name+'（台面上发光提示）。':'')),selectFirst:id}
 }
 if(!view.enabled)return{kind:'select',selectFirst}
 // A collected sample acts on itself: quench → wait → process → handoff → inject.
 if(entityId.startsWith('sample:')){
  const sampleId=entityId.slice(7),sample=view.samples.find(s=>s.id===sampleId)
  if(!sample)return{kind:'select',selectFirst}
  const actions=sampleDropActions(snapshot,context,sampleId)
  if(sample.status==='collected'&&actions.quench?.enabled)return execute('开始样品独立终止',command('quench',{sampleId}))
  if(sample.status==='quenching'){
   if(sample.quenchDurationMs!==null&&sample.quenchElapsedMs>=sample.quenchDurationMs)return execute('确认终止完成',command('complete_quench',{sampleId}))
   return info(entityId,'样品正在独立终止计时；计时结束后再点它确认完成。')
  }
  if(actions.process?.enabled&&sample.nextStep)return execute('记录下一项前处理',command('process',{sampleId,stepType:sample.nextStep}))
  if(sample.location==='hplc')return execute('进样并核对分析资格',command('inject',{sampleId}))
  if(actions.handoff?.enabled)return execute('按编号交接至HPLC',command('handoff',{sampleId}))
  return info(entityId,describe(entityId).use||'样品按步骤处理；当前没有可执行的下一步。')
 }
 // Processing stations act on the currently selected sample, mirroring the drag targets.
 if(['quench','prep-station','filter'].includes(entityId)){
  const sample=view.samples.find(s=>s.id===view.selectedSampleId)
  if(sample)return execute('将当前样品送至'+describe(entityId).name,{kind:'drop',entityId:'sample:'+sample.id,targetId:entityId,contextKey:view.contextKey})
  return info(entityId,'先在样品架选择要处理的样品，再点这里。')
 }
 if(entityId==='hplc'){
  const sample=view.samples.find(s=>s.id===view.selectedSampleId)
  if(sample&&sample.location==='hplc')return execute('进样并核对分析资格',command('inject',{sampleId:sample.id}))
  if(sample)return execute('将当前样品交接至HPLC',{kind:'drop',entityId:'sample:'+sample.id,targetId:'hplc',contextKey:view.contextKey})
  return info(entityId,'样品完成终止与前处理后，送到这里进样分析。')
 }
 // Due timeline work pulses on the instrument itself.
 if(view.duePumpId&&entityId==='feed-system')return execute('执行到期补料',command('pump',{pumpId:view.duePumpId}))
 if(view.dueEventLotId&&entityId==='reagent:'+view.dueEventLotId)return chain('执行到期计划操作')
 if(view.dueEventType&&['sample','endpoint'].includes(view.dueEventType)&&entityId==='reaction')return chain('执行到期计划操作')
 const step=guide.enabled?guide.currentSmallStepId:null
 if(step&&DOSING_STEPS.includes(step)){
  const lotId=guide.addition?.lotId??view.selectedLotId
  if(lotId&&entityId==='reagent:'+lotId)return chain('加入本步试剂')
  if(entityId==='pipette'||entityId==='reaction'||entityId==='tip-box')return chain('完成本步移液')
  if(entityId==='ice-box')return info(entityId,'点盒内发光的酶管，自动完成取酶与加样。')
  if(entityId.startsWith('reagent:'))return info(entityId,'本步暂不需要它；轮到时台面会发光提示。')
  return info(entityId)
 }
 if(step&&DEVICE_STEPS.includes(step)&&['reaction','equipment'].includes(entityId))return chain(describe(entityId).name)
 if(step==='inoculate'&&['inoculation','reaction'].includes(entityId))return chain('记录本组接种')
 if(step==='scheme')return info('reaction','原文 DMSO 配比有两处记载；请在任务卡选择教师指定的方案。')
 const editing=['assembling','configuring'].includes(view.phase)
 if(editing&&entityId==='pipette')return execute('设置移液量',{kind:'page',value:0,contextKey:view.contextKey})
 if(editing&&entityId.startsWith('reagent:'))return info(entityId,'本步暂不需要它；轮到时台面会发光提示。')
 if(view.phase==='running'&&entityId==='reaction')return info(entityId,'反应进行中；到期时点反应管会发光提示，点它完成取样或补料。')
 if(view.phase==='running'&&entityId==='equipment')return info(entityId,'设备运行中；如需暂停请使用任务卡。')
 return{kind:'info',...(()=>{const d=describe(entityId);return{title:d.name,body:d.use||'按当前步骤指引操作。'}})(),selectFirst}
}
