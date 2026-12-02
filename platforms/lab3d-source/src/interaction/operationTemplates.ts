import {toolForVolume} from './transferPreparation.ts'
import type {DeepReadonly,LabSnapshot,SampleRecord,WorkbenchContext} from '../lab/types.ts'
import type {GuideState} from '../teaching/steps.ts'
import {sampleProtocol} from '../lab/samples.ts'
import {primaryContainer} from './presets.ts'
import {lotLiquidColor} from './liquidPalette.ts'
import type {InSceneView,SceneCommand} from './inSceneTypes.ts'
import type {OperationPlan,PlannedAction,OperationBinding,DemoRequest} from './choreographyTypes.ts'
export function operationBinding(s:DeepReadonly<LabSnapshot>,ctx:WorkbenchContext,view:InSceneView,guide:GuideState):OperationBinding{
 const run=s.runs.find(r=>r.id===ctx.runId)
 return{scope:view.contextKey+'|'+(run?.planVersion??0)+'|'+(view.visualResetKey??''),stage:view.phase+'|'+(guide.currentStepId??'')+'|'+(view.phase==='running'?view.selectedSampleId??'':'')}
}
/** Reads existing plans/protocols. No defaults for missing experimental quantities. */
export function getOperationPlan(s:DeepReadonly<LabSnapshot>,ctx:WorkbenchContext,view:InSceneView,guide:GuideState):OperationPlan{
 const run=s.runs.find(r=>r.id===ctx.runId),a=guide.addition,c=primaryContainer(s,ctx),lot=s.reagentLots.find(l=>l.id===(a?.lotId??view.selectedLotId))
 const volume=a?.volumeUl??a?.suggestedVolumeUl,scale=Math.max(0,...view.volumes)
 const transfer=lot&&volume!==null&&volume!==undefined&&Number.isFinite(volume)&&volume>0&&scale>0?{lotId:lot.id,volumeUl:volume,scaleUl:scale,color:lotLiquidColor(lot)}:undefined
 const plan:OperationPlan={binding:operationBinding(s,ctx,view,guide),label:guide.title,actions:[],blockedReason:null,demo:{kind:'transfer',label:'取液与排液动作演示',sourceId:lot?'reagent:'+lot.id:undefined,targetId:'reaction',transfer}}
 const select=(entityId:string,label:string):PlannedAction=>({kind:'select',entityId,label,targetId:entityId})
 const command=(command:SceneCommand,label:string,targetId='reaction',extra:Partial<Extract<import('./inSceneTypes.ts').InSceneIntent,{kind:'command'}>>={}):PlannedAction=>({kind:'intent',label,targetId,intent:{kind:'command',command,...extra,contextKey:view.contextKey}})
 const deny=(reason:string)=>({...plan,actions:[],blockedReason:reason})
 const demo=(kind:DemoRequest['kind'],targetId:string,label:string)=>{plan.demo={kind,targetId,label}}
 if(!run||!view.enabled||!guide.enabled)return deny('请先开始本路线原位操作练习；已有记录保留。')
 const step=guide.currentSmallStepId
 if(step==='scheme')return deny('请先切回手动确认文献方案；不自动代选DMSO配比。')
 if(step==='other-group')return deny('请先切换并准备另一实验组，再进行启动审核。')
 if(['draft','finished','aborted'].includes(view.phase))return deny('请先手动开始装配，或查看已有实验记录。')
 if(['choose','volume','retrieve','aspirate','dispense'].includes(step??'')){
  if(view.pending){
   if(!a?.canDispense)return deny(a?.missing[0]??'吸液依据已变化，请先弃液，再重新选择批次与量程。')
   plan.actions=[command('dispense','排液入反应管')];return plan
  }
  if(a?.plannedRemainingUl===null||!transfer||!a?.presets.some(p=>p.volumeUl===transfer.volumeUl&&p.enabled))return deny('当前用量或试剂依据不完整，请手动核对当前批次与可用量程。')
  plan.label='本次加入'+a.reagentName+' '+transfer.volumeUl+' μL'
  plan.actions=[select('reagent:'+transfer.lotId,'选择'+a.reagentName)]
  if(run.routeMode.startsWith('R1_')&&lot?.activities.length&&!view.retrievedLotIds.includes(lot.id))plan.actions.push(command('retrieve','从冰盒取用酶液','ice-box',{lotId:lot.id}))
  plan.actions.push({kind:'intent',label:'选择 '+transfer.volumeUl+' μL 档位',targetId:'pipette',intent:{kind:'volume',value:transfer.volumeUl,contextKey:view.contextKey}})
  if(toolForVolume(transfer.volumeUl)==='micropipette'&&(!view.tipAttached||view.preparation?.tipSourceLotId&&view.preparation.tipSourceLotId!==transfer.lotId))plan.actions.push({kind:'intent',label:'装枪头',targetId:'pipette',intent:{kind:'tip',command:'attach',contextKey:view.contextKey}})
  for(const entityId of ['reagent:'+transfer.lotId,'reaction'])if(!view.preparation?.openEntityIds.includes(entityId))plan.actions.push({kind:'intent',label:'打开容器盖',targetId:entityId,intent:{kind:'handling',command:'open',entityId,contextKey:view.contextKey}})
  plan.actions.push(command('aspirate','吸液 '+transfer.volumeUl+' μL','pipette',{lotId:transfer.lotId}),command('dispense','排液入反应管'))
  return plan
 }
 if(step==='mix'){demo('mix','reaction','混匀动作演示');plan.actions=[command('mix','混匀本组反应液')];return plan}
 if(['place','commit','reference'].includes(step??'')){
  demo('place','equipment','放置与设备设定动作演示')
  plan.actions=[select('equipment','选择本组设备'),...(!view.placed?[command('place','放入设备','equipment')]:[]),command('reference','选择文献拟设定值','equipment'),command('commit','确认条件（非实测）','equipment')];return plan
 }
 if(step==='audit'){demo('device','equipment','设备启动动作演示');plan.actions=[command('audit','核对启动条件'),command('start','启动反应','equipment')];return plan}
 if(step==='start'){demo('device','equipment','设备启动动作演示');plan.actions=[command('start','启动反应','equipment')];return plan}
 if(step==='inoculate'){
  demo('inoculate','inoculation','接种身份记录动作示意')
  if(run.dataKind!=='teaching_fixture')return deny('接种量或依据待确认，请手动核对；不自动生成细胞量。')
  plan.actions=[select('inoculation','选择接种区'),command('inoculate','记录教学接种身份（细胞量未知）','inoculation')];return plan
 }
 if(step==='event'){
  if(guide.primaryAction?.intent.kind==='hud'&&guide.primaryAction.intent.command==='timeline')return deny('请先手动核对操作计划；自动辅助不决定取样时点、策略或补料量。')
  const event=s.timelineEvents.filter(e=>e.runId===ctx.runId&&['due','in_progress'].includes(e.status)).sort((a,b)=>a.dueAtMs-b.dueAtMs||a.sameTimeOrder-b.sameTimeOrder)[0]
  if(!event||(event.type==='endpoint'?event.targetId!==run.id:event.targetId!==c?.id))return deny('请先定位当前到期任务对应的实验组。')
  const id=event.actionSpecification.lotId
  if(['feed','enzyme_feed'].includes(event.type)&&(typeof id!=='string'||typeof event.actionSpecification.volumeUl!=='number'))return deny('补料用量或来源未确认，请先手动核对计划。')
  plan.actions=[command('event','执行已确认的到期任务','reaction',typeof id==='string'?{lotId:id}:{})];return plan
 }
 if(step==='process'){
  const sample=s.samples.find(v=>v.id===view.selectedSampleId&&v.runId===ctx.runId&&v.groupId===ctx.groupId)
  demo('quench','quench','样品放置与处理动作演示（不推进计时）')
  if(!sample||sample.collectedAtMs===null)return deny('请先按编号选择已经采集的样品；不自动决定取样时间或体积。')
  const protocol=sampleProtocol(structuredClone(sample) as SampleRecord)
  plan.demo.sourceId='sample:'+sample.id
  if(protocol.quenchProtocolId==='unknown')return deny('终止或前处理参数待确认，请手动核对；不套用其他路线参数。')
  if(['invalid','exhausted','planned'].includes(sample.status))return deny('当前样品状态不可继续处理，请先核对样品记录。')
  plan.actions=[select('sample:'+sample.id,'选择当前样品')]
  if(sample.status==='collected')plan.actions.push(command('quench','开始样品独立终止','quench',{sampleId:sample.id}))
  if(['collected','quenching'].includes(sample.status)){
   plan.actions.push({kind:'wait_sample',sampleId:sample.id,label:'等待样品终止计时（动画倍速不改变计时）',targetId:'quench'},command('complete_quench','确认终止流程完成','quench',{sampleId:sample.id}))
  }
  if(protocol.requiredSteps.length&&run.dataKind!=='teaching_fixture')return deny('实际前处理参数未提供，请手动核对；不默认完全回收。')
  for(const stepType of protocol.requiredSteps.slice(sample.processingStepIds.length))plan.actions.push(command('process','记录教学前处理（未知参数保留）','prep-station',{sampleId:sample.id,stepType}))
  if(sample.location!=='hplc')plan.actions.push(command('handoff','按编号交接样品（定量缺项保留）','hplc',{sampleId:sample.id}))
  if(plan.actions.length===1)return deny('样品已交接，请手动核对分析方法与原始数据。')
  return plan
 }
 if(step==='analysis')return deny('请手动核对原始信号、方法与标曲；自动辅助不生成色谱或浓度。')
 return deny('请先按已确认计划采集样品或确认当前任务；不自动决定缺失参数。')
}
