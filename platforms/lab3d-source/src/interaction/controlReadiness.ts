import {aspirationPreparationReason,type TransferTool} from './transferPreparation.ts'
import {requiredGroupIds,validateTeachingPlanStart} from '../lab/teachingPlan.ts'
import type {DeepReadonly,LabSnapshot,WorkbenchContext} from '../lab/types.ts'
import {applySopAction,validateSopStart} from '../lab/sop.ts'
import {validateStart} from '../lab/stateMachine.ts'
import {validateImmersiveConditions,validateInteractionAction,manipulationState} from '../lab/interactionProtocol.ts'
import {getAdditionGuide} from '../teaching/additionGuide.ts'
import {primaryContainer} from './presets.ts'
import {guideDisabledReason} from '../ui/language.ts'
import type {InSceneView,ControlAvailability} from './inSceneTypes.ts'

/** Read-only presentation preview; private candidates are discarded, never installed or dispatched. */
export function getControlReadiness(s:DeepReadonly<LabSnapshot>,ctx:WorkbenchContext,draft:{temperature:number;ph:number|null;rpm:number|null;tool?:TransferTool;tipAttached?:boolean;tipSourceLotId?:string|null;openEntityIds?:string[]},selected:string,volume:number|null){
 const run=s.runs.find(r=>r.id===ctx.runId)!,state=manipulationState(s,ctx),container=primaryContainer(s,ctx)
 const addition=getAdditionGuide(s,ctx,selected,volume),editing=['assembling','configuring'].includes(run.phase)
 const ready:NonNullable<InSceneView['controlAvailability']>={}
 const allow=(enabled:boolean,reason:string):ControlAvailability=>({enabled,reason:enabled?undefined:guideDisabledReason(reason)})
 const editingReason=!state.enabled?'请开始／新建原位操作练习，已有记录保留。':!editing?'当前阶段请按运行或样品任务继续操作。':state.pending?'请先排液或弃液，再调整设备。':''
 for(const name of ['temperature','ph','rpm','reference'] as const)ready[name]=allow(!editingReason,editingReason)
 ready.volume=allow(state.enabled&&editing&&!state.pending,!state.enabled?'请开始／新建原位操作练习，已有记录保留。':state.pending?'已吸液，请先排液或弃液。':'请在配制阶段选择量程。')
 ready.aspirate=allow(addition.canAspirate,state.pending?'已吸液，请先排液或弃液。':addition.missing[0]??'请先选择当前批次的可用量程。')
 ready.dispense=allow(addition.canDispense,addition.pending?addition.missing[0]??'账本已更新，请先弃液，再重新选择批次与量程。':'请先选择量程并吸液。')
 if(draft.tool&&draft.openEntityIds){
  const preparation=addition.lotId&&volume!==null?aspirationPreparationReason({tool:draft.tool,tipAttached:!!draft.tipAttached,tipSourceLotId:draft.tipSourceLotId??null,openEntityIds:draft.openEntityIds},addition.lotId,volume):null
  if(ready.aspirate.enabled&&preparation)ready.aspirate=allow(false,preparation)
  if(ready.dispense.enabled&&(draft.tool??'micropipette')==='micropipette'&&!draft.tipAttached)ready.dispense=allow(false,'当前视图未保留枪头，请先弃液，再重新装枪头并吸液。')
  if(ready.dispense.enabled&&!draft.openEntityIds.includes('reaction'))ready.dispense=allow(false,'请先打开本组反应容器盖，再排液。')
 }
 ready.discard=allow(addition.canDiscard,'移液器尚无待排液操作。')
 const clone=()=>structuredClone(s) as LabSnapshot
 const candidate=clone(),candidateRun=candidate.runs.find(r=>r.id===run.id)!
 const conditions={groupId:ctx.groupId,temperatureC:draft.temperature,ph:draft.ph,equipmentPlaced:true,agitationRpm:draft.rpm,note:'教学设定；非传感器实测。'}
 const conditionIssues=validateImmersiveConditions(candidate,candidateRun,ctx.groupId,draft.rpm)
 if(!conditionIssues.length)conditionIssues.push(...applySopAction(candidate,candidateRun,{id:'presentation-preview',type:'sop.conditions',runId:run.id,expectedRevision:run.revision,payload:conditions}))
 const conditionBlock=conditionIssues.find(i=>i.severity==='block')
 const resetIndex=s.operationHistory.findLastIndex(o=>o.action.runId===run.id&&o.action.type==='run.reset')
 const alreadyConfirmed=s.operationHistory.slice(resetIndex+1).some(o=>o.result.accepted&&o.action.runId===run.id&&o.action.type==='sop.conditions'&&typeof o.action.payload==='object'&&o.action.payload!==null&&'groupId' in o.action.payload&&o.action.payload.groupId===ctx.groupId)
 const conditionReason=conditionBlock?.ruleId==='sop.conditions_order'&&alreadyConfirmed?'本组条件已确认；如需更改，请重新开始本次练习。':conditionBlock?.message
 ready.commit=allow(!editingReason&&!conditionBlock,editingReason||conditionReason||'请核对本组设备条件。')
 const placement=validateInteractionAction(clone(),{...run,groupIds:[...run.groupIds]},{id:'presentation-preview',type:'interaction.place',runId:run.id,expectedRevision:run.revision,payload:{groupId:ctx.groupId,deviceId:run.routeMode.startsWith('R1_')?'R1_incubator':run.routeMode==='R2_hydrolysis'?'R2_water_bath':run.routeMode==='R3_shake_flask'?'R3_shaker':'R3_fermenter_control_cabinet'}})
 ready.place=allow(!editingReason&&!placement.some(i=>i.severity==='block'),editingReason||placement.find(i=>i.severity==='block')?.message||'请先完成本组加样与混匀，再放入设备。')
 ready.mix=allow(state.enabled&&editing&&!state.pending&&!!container,editingReason||'请先准备本组反应容器。')
 const startCopy=clone(),startRun=startCopy.runs.find(r=>r.id===run.id)!
 const issues=[...validateSopStart(s,run),...validateStart(startRun,startCopy.groups,requiredGroupIds(s,run))]
 if(s.containers.some(c=>c.runId===run.id&&requiredGroupIds(s,run).includes(c.groupId)&&!s.parallelSources.some(p=>p.containerId===c.id)&&(!c.mixed||c.nominalVolumeUl.value===null||Math.abs(c.nominalVolumeUl.value-c.targetVolumeUl)>1e-8)))issues.push({ruleId:'start.ledger_not_ready',severity:'block',message:'请先完成各组加样、混匀与目标体积核对。'})
 const clock=s.clocks.find(c=>c.runId===run.id)
 if(s.timelineEvents.some(e=>e.runId===run.id)&&clock?.planVersion!==run.planVersion)issues.push({ruleId:'timeline.plan_stale',severity:'block',message:'实验方案已变化，请先核对时间计划。'})
 const startReason=issues.find(i=>i.severity==='block')?.message
 ready.audit=allow(state.enabled&&editing&&!state.pending&&!startReason,editingReason||startReason||'请在准备阶段核对各组启动条件。')
 const planReason=validateTeachingPlanStart(s,run)[0]?.message
 ready.start=allow(state.enabled&&run.phase==='ready'&&!state.pending&&!startReason&&!planReason,!state.enabled?'请开始／新建原位操作练习。':state.pending?'请先排液或弃液。':startReason||planReason||'请先通过各组启动审核。')
 ready.pause=allow(state.enabled&&run.phase==='running','请先完成准备并启动实验。')
 return {controlAvailability:ready,volumeChoices:addition.presets}
}
