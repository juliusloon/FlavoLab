import {toolForVolume,pipetteModelForVolume,pipetteModelLabel,transferToolLabel,aspirationPreparationReason,type TransferTool} from './transferPreparation.ts'
import {requiredGroupIds,validateTeachingPlanStart} from '../lab/teachingPlan.ts'
import {buildRecommendedPlan} from '../lab/planTemplate.ts'
import {lotLiquidColor} from './liquidPalette.ts'
import {getControlReadiness} from './controlReadiness.ts'
import {currentAdditionLot} from '../teaching/additionGuide.ts'
import { validateStart } from '../lab/stateMachine.ts'
import type { LabStore,WorkbenchContext,LabSnapshot,SampleRecord,SampleProcessingKind,ValidationIssue } from '../lab/types.ts'
import type { InSceneIntent,InSceneView,SceneOutcome } from './inSceneTypes.ts'
import {manipulationState} from '../lab/interactionProtocol.ts'
import {primaryContainer,createAdditionPresets} from './presets.ts'
import {getSopDefinition} from '../lab/sopDefinitions.ts'
import {validateSopStart,getSopProgress,selectableLots} from '../lab/sop.ts'
import {sampleProtocol} from '../lab/samples.ts'
import {emptyProcessingParameters} from '../lab/sampleProtocols.ts'
import {createOperationId} from '../lab/ids.ts'

export function createInSceneSession(options:{store:LabStore;getContext():WorkbenchContext;getSelectedEntity():string;getSelectedSampleId():string|null;selectEntity(id:string):void;selectSample(id:string):void;onOutcome(result:SceneOutcome):void;onChange():void}){
 const {store}=options
 const injectionIntents=new Map<string,{id:string;type:string;runId:string;expectedRevision:number;payload:unknown}>()
 const drafts=new Map<string,{reset:string;tipSequence:number;tipAttached:boolean;tool:TransferTool;tipSourceLotId:string|null;openEntityIds:string[];volumeLotId:string|null;volume:number|null;temperature:number;ph:number|null;rpm:number|null;report:string}>()
 function current(){
  const s=store.getSnapshot(),ctx=options.getContext(),run=s.runs.find(r=>r.id===ctx.runId)!
  const key=ctx.runId+'|'+ctx.groupId,reset=s.operationHistory.findLast(o=>o.action.runId===ctx.runId&&o.action.type==='run.reset')?.action.id??''
  let draft=drafts.get(key)
  if(!draft||draft.reset!==reset){
   const history=s.operationHistory,resetIndex=history.findLastIndex(o=>o.action.runId===ctx.runId&&o.action.type==='run.reset')
   const own=history.slice(resetIndex+1).filter(o=>o.action.runId===ctx.runId&&o.action.type==='sop.conditions')
   const fact=own.findLast(o=>typeof o.action.payload==='object'&&o.action.payload!==null&&'groupId' in o.action.payload&&o.action.payload.groupId===ctx.groupId)?.action.payload
   const p=typeof fact==='object'&&fact!==null?fact as Record<string,unknown>:null
   draft={reset,tipSequence:0,tipAttached:false,tool:'micropipette',tipSourceLotId:null,openEntityIds:[],volumeLotId:null,volume:null,temperature:typeof p?.temperatureC==='number'?p.temperatureC:25,ph:run.routeMode==='R3_fermenter'?(typeof p?.ph==='number'?p.ph:6.5):getSopDefinition(run.routeMode).ph,rpm:run.routeMode==='R3_fermenter'?(typeof p?.agitationRpm==='number'?p.agitationRpm:300):null,report:'尚无进样结果'}
   drafts.set(key,draft)
  }
  return{s,ctx,run,key,draft,transfer:manipulationState(s,ctx),container:primaryContainer(s,ctx)}
 }
 function sourceEntity(s:ReturnType<LabStore['getSnapshot']>,ctx:WorkbenchContext,entity:string,draft:{volumeLotId:string|null}){
  if(entity.startsWith('reagent:'))return entity
  const prior=draft.volumeLotId
  return prior&&getSopProgress(s,ctx).recommendedLotIds.includes(prior)?'reagent:'+prior:entity
 }
 function finish(accepted:boolean,message:string,targetId='reaction',issues:readonly ValidationIssue[]=[]):SceneOutcome{
  const result={accepted,message,targetId,ruleIds:issues.map(i=>i.ruleId)}
  options.onOutcome(result);options.onChange();return result
 }
 function fail(message:string,target='reaction'){return finish(false,message,target)}
 function dispatch(type:string,payload:unknown,message:string,target='reaction',operationId?:string){
  const {run}=current()
  let envelope=operationId?injectionIntents.get(operationId):undefined
  if(!envelope){envelope={id:createOperationId('in-scene'),type,runId:run.id,expectedRevision:run.revision,payload};if(operationId)injectionIntents.set(operationId,envelope)}
  const result=store.dispatch(envelope)
  if(operationId&&!result.accepted)injectionIntents.delete(operationId)
  const stale=result.issues.some(i=>/preview_stale|preview_conflict|transfer_changed/.test(i.ruleId))
  if(result.accepted&&type==='interaction.aspirate'&&typeof payload==='object'&&payload!==null&&'lotId' in payload&&typeof payload.lotId==='string')current().draft.tipSourceLotId=payload.lotId
  if(result.accepted&&type==='ledger.add'){const draft=current().draft;draft.volume=null;draft.volumeLotId=null}
  if(stale){const draft=current().draft;draft.volume=null;draft.volumeLotId=null}
  const feedbackTarget=!result.accepted&&(target==='equipment'||result.issues.some(i=>i.ruleId.startsWith('sop.')||i.ruleId==='interaction.cold_handling'))?'reaction':target
  return finish(result.accepted,result.accepted?message:stale?'账本已更新，请重新选择当前批次和量程；有待排液操作时请先弃液。':result.issues.find(i=>i.severity==='block')?.message??'操作未完成，请核对当前步骤。',feedbackTarget,result.issues)
 }
 function autoConfirmPlan():SceneOutcome|null{
  const fresh=current()
  const built=buildRecommendedPlan(fresh.s,fresh.run.id)
  if(!built)return null
  return dispatch('timeline.plan',{events:built.events,pausePolicy:built.pausePolicy,teachingPlan:built.teachingPlan},'已按推荐教学计划自动确认取样与操作安排（教学设定，可在时间轴查看或调整）。','equipment')
 }
 function perform(intent:InSceneIntent):SceneOutcome{
  const {s,ctx,run,key,draft,transfer,container}=current()
  if(intent.contextKey&&intent.contextKey!==key)return fail('实验或组别已切换，请在当前视图重新操作。')
  if(intent.kind==='handling'||intent.kind==='tool'){
   if(!transfer.enabled||!['assembling','configuring'].includes(run.phase)||(intent.kind==='tool'&&transfer.pending))return fail('请先进入配制练习；待排液时请先排液或弃液。','pipette')
   if(intent.kind==='tool'){
    if(!['micropipette','graduated_pipette','teaching_dispenser'].includes(intent.tool))return fail('请选择本次体积适用的移液或加液工具。','pipette')
    draft.tool=intent.tool;draft.tipAttached=false;draft.tipSourceLotId=null
    return finish(true,transferToolLabel(draft.tool)+'；请准备洁净耗材。','pipette')
   }
   if(intent.entityId!=='reaction'&&!s.reagentLots.some(l=>'reagent:'+l.id===intent.entityId&&selectableLots(s,run.id).some(v=>v.id===l.id)))return fail('盖子不属于当前实验，请重新选择。')
   draft.openEntityIds=draft.openEntityIds.filter(id=>id!==intent.entityId)
   if(intent.command==='open')draft.openEntityIds.push(intent.entityId)
   return finish(true,intent.command==='open'?'容器盖已打开（操作准备，不计为加样）。':'容器盖已关闭。',intent.entityId)
  }
  if(intent.kind==='tip'){
   if(!transfer.enabled||!['assembling','configuring'].includes(run.phase)||transfer.pending)return fail('请在配制阶段、排液或弃液后更换枪头。','pipette')
   if(draft.tool!=='micropipette')return finish(true,'刻度移液管／加液管路无需枪头，可直接量取。','pipette')
   draft.tipAttached=true;draft.tipSourceLotId=null;draft.tipSequence++;return finish(true,'枪头已就位（教学示意，不替代加样记录）。','pipette')
  }
  if(intent.kind==='volume'||intent.kind==='temperature'||intent.kind==='ph'||intent.kind==='rpm'){
   if(!['assembling','configuring'].includes(run.phase))return fail('请在配制与条件设置阶段调整拟设定值。','equipment')
   if(!Number.isFinite(intent.value))return fail('设定值必须为有效数值。','equipment')
   if(intent.kind==='volume'){
    if(!transfer.enabled)return fail('请新建原位操作练习；已有记录与原流程保留。','pipette')
    if(transfer.pending)return fail('请先排液或弃液，不能在待排液期间重新吸液。','pipette')
    const source=currentAdditionLot(s,ctx,sourceEntity(s,ctx,options.getSelectedEntity(),draft))
    if(!source)return fail('请先选择当前步骤的试剂。','pipette')
    const policy=container?s.ledgerPolicies[container.id]:null
    if(!policy||intent.value<policy.minTransferUl||intent.value>policy.maxTransferUl)return fail('该档位超出本次器材的移液范围。','pipette')
    if(draft.tool!==toolForVolume(intent.value)){draft.tool=toolForVolume(intent.value);draft.tipAttached=false;draft.tipSourceLotId=null}
    draft.volume=intent.value;draft.volumeLotId=source.id
   }else if(intent.kind==='temperature'){if(intent.value<10||intent.value>100)return fail('温度设定范围为10–100°C。','equipment');draft.temperature=Math.round(intent.value)}
   else if(intent.kind==='ph'){if(intent.value<0||intent.value>14)return fail('请核对pH设定。','equipment');draft.ph=Math.round(intent.value*10)/10}
   else{if(intent.value<100||intent.value>1200)return fail('请核对搅拌设定范围。','equipment');draft.rpm=Math.round(intent.value)}
   options.onChange();return{accepted:true,message:intent.kind==='volume'?'已按'+pipetteModelLabel(pipetteModelForVolume(intent.value))+'拟设定 '+intent.value+' μL。':'拟设定值已更新；确认后才保存条件。',targetId:intent.kind==='volume'?'pipette':'equipment',ruleIds:[]}
  }
  if(intent.kind==='drop'){
   const source=intent.entityId,target=intent.targetId
   if(source==='pipette'){
    if(target?.startsWith('reagent:')){options.selectEntity(target);return perform({kind:'command',command:'aspirate',lotId:target.slice(8),contextKey:key})}
    if(target==='reaction')return perform({kind:'command',command:'dispense',contextKey:key})
    return fail('请将移液器移至试剂吸液，或移至本组反应容器排液。','pipette')
   }
   if(source.startsWith('reagent:')){
    if(target==='reaction')return fail('不能直接倾倒酶管；请先取用酶液，再用移液器吸取。')
    if(target!==null&&target!=='workspace'&&target!=='ice-box')return fail('请将本步酶管取到冰盒旁的台面，再用移液器吸液。','ice-box')
    if(target==='ice-box')return fail('请将本步酶管移出冰盒，再用移液器吸液。','ice-box')
    return perform({kind:'command',command:'retrieve',lotId:source.slice(8),contextKey:key})
   }
   if(source==='reaction')return target==='equipment'?perform({kind:'command',command:'place',contextKey:key}):fail('请将反应容器放入对应恒温设备。')
   if(source.startsWith('sample:')){
    const sampleId=source.slice(7);options.selectSample(sampleId)
    if(target==='hplc')return perform({kind:'command',command:'handoff',sampleId,contextKey:key})
    if(target==='quench')return perform({kind:'command',command:'quench',sampleId,contextKey:key})
    if(target==='filter')return perform({kind:'command',command:'process',sampleId,stepType:'filter_0_45um',contextKey:key})
    if(target==='prep-station')return perform({kind:'command',command:'process',sampleId,contextKey:key})
    return fail('请选择当前样品对应的终止、前处理或HPLC工位。',source)
   }
   return fail('当前器材不需要拖动。',source)
  }
  if(intent.kind!=='command')return fail('请核对原位操作类型。')
  const command=intent.command
  const sampleId=intent.sampleId??options.getSelectedSampleId()??s.samples.findLast(v=>v.runId===ctx.runId&&v.groupId===ctx.groupId&&v.collectedAtMs!==null)?.id
  const sample=s.samples.find(v=>v.id===sampleId&&v.runId===ctx.runId&&v.groupId===ctx.groupId)
  if(command==='reference'){
   const d=getSopDefinition(run.routeMode);draft.temperature=d.temperatureC;draft.ph=d.ph;draft.rpm=run.routeMode==='R3_fermenter'?600:null
   options.onChange();return{accepted:true,message:'已选择文献设定；请确认保存。',targetId:'equipment',ruleIds:[]}
  }
  if(command==='retrieve')return dispatch('interaction.retrieve',{groupId:ctx.groupId,lotId:intent.lotId??options.getSelectedEntity().replace(/^reagent:/,'')},'已从冰盒取用本组酶液（教学操作，未测量温度）。','ice-box')
  if(command==='discard')return dispatch('interaction.discard',{groupId:ctx.groupId},'已取消，未扣库存。','pipette')
  if(command==='aspirate'){
   if(!container||draft.volume===null)return fail('请先在移液器上选择量程。','pipette')
   const source=currentAdditionLot(s,ctx,sourceEntity(s,ctx,options.getSelectedEntity(),draft)),lotId=intent.lotId??source?.id,lot=s.reagentLots.find(l=>l.id===lotId)
   if(!lot)return fail('请先选择当前步骤的试剂。','pipette')
   if(draft.volumeLotId!==lot.id){draft.volume=null;draft.volumeLotId=null;return fail('当前批次已变化，请重新选择量程。','pipette')}
   if(!transfer.pending){
    const preparation=aspirationPreparationReason({tool:draft.tool,tipAttached:draft.tipAttached,tipSourceLotId:draft.tipSourceLotId,openEntityIds:draft.openEntityIds},lot.id,draft.volume)
    if(preparation)return fail(preparation,'pipette')
   }
   return dispatch('interaction.aspirate',{containerId:container.id,lotId,volumeUl:draft.volume,expectedLedgerRevision:container.revision,expectedStockVolumeUl:lot.availableVolumeUl},'已吸 '+draft.volume+' μL，请排到反应管。','pipette')
  }
  if(command==='dispense'){
   if(!transfer.pending)return fail('请先选择量程并吸液，不能空枪加样。','reaction')
   if(draft.tool==='micropipette'&&!draft.tipAttached)return fail('当前视图未保留枪头，请先弃液，再重新装枪头并吸液。','pipette')
   if(!draft.openEntityIds.includes('reaction'))return fail('请先打开本组反应容器盖，再排液。')
   const {operationId,planVersion:_,...p}=transfer.pending
   return dispatch('ledger.add',{...p,aspirationOperationId:operationId},'已加入 '+p.volumeUl+' μL，当前总量 '+((container?.nominalVolumeUl.value??0)+p.volumeUl)+' μL。')
  }
  if(command==='place')return dispatch('interaction.place',{groupId:ctx.groupId,deviceId:run.routeMode.startsWith('R1_')?'R1_incubator':run.routeMode==='R2_hydrolysis'?'R2_water_bath':run.routeMode==='R3_shake_flask'?'R3_shaker':'R3_fermenter_control_cabinet'},'本组容器已放入设备；请设置并确认条件。','equipment')
  if(command==='commit')return dispatch('sop.conditions',{groupId:ctx.groupId,temperatureC:draft.temperature,ph:draft.ph,equipmentPlaced:true,agitationRpm:draft.rpm,note:'原位控件确认的教学设定；温度、pH与转速均不是传感器实测。'},'本组设备设定已保存。','equipment')
  if(command==='mix')return container?dispatch('ledger.mix',{containerId:container.id},'本组混匀已记录。'):fail('本组没有可混匀容器。')
  if(command==='audit'){
   const copy=structuredClone(s) as LabSnapshot
   const issues=[...validateSopStart(s,run),...validateStart(copy.runs.find(r=>r.id===run.id)!,copy.groups,requiredGroupIds(s,run))]
   const clock=s.clocks.find(c=>c.runId===run.id)
   if(s.timelineEvents.some(e=>e.runId===run.id)&&clock?.planVersion!==run.planVersion)issues.push({ruleId:'timeline.plan_stale',severity:'block',message:'方案已变化，请先核对时间计划。'})
   if(issues.length)return finish(false,issues[0].message,'reaction',issues)
   if(run.phase==='assembling'){const r=dispatch('run.transition',{nextPhase:'configuring'},'已核对配制条件。');if(!r.accepted)return r}
   const reviewed=dispatch('run.transition',{nextPhase:'ready'},'启动审核通过；请点击设备Start。','equipment')
   if(reviewed.accepted&&validateTeachingPlanStart(current().s,current().run).length){
    const planned=autoConfirmPlan()
    if(planned?.accepted)return finish(true,'启动审核通过；已按推荐教学计划自动确认取样与操作安排，点击设备 Start 即可开始。','equipment')
   }
   return reviewed
  }
  if(command==='start'){
   if(run.phase==='ready'&&validateTeachingPlanStart(s,run).length){
    const planned=autoConfirmPlan()
    if(planned&&!planned.accepted)return planned
   }
   const started=dispatch('run.transition',{nextPhase:'running'},'设备已启动，反应开始；设备门与容器盖已关闭。','equipment')
   if(started.accepted){draft.openEntityIds=[];options.onChange()}
   return started
  }
  if(command==='pause')return dispatch('timeline.control',{command:s.clocks.find(c=>c.runId===run.id)?.status==='paused'?'resume':'pause',reason:'学生在设备上暂停实验计时'},'已更新设备运行状态。','equipment')
  if(command==='inoculate')return dispatch('sop.inoculation',{groupId:ctx.groupId,strainId:'BS400G',reference:'原位教学接种身份确认；接种细胞量未知。'},'已记录本组工程菌接种依据。','inoculation')
  if(command==='scheme')return dispatch('sop.dmso',{groupId:ctx.groupId,percent:intent.percent??5,basis:'教师任务在原位控件选择文献配方；保留5%与0.5%冲突。'},'已记录本组DMSO方案选择。')
  if(command==='sample')return container?dispatch('sample.quickCollect',{sourceContainerId:container.id,volumeUl:intent.volumeUl??100},'本组样品已采集；取样不等于终止。','sample-rack'):fail('请先准备本组反应容器。')
  if(command==='finish')return dispatch('run.transition',{nextPhase:'finished'},'已记录反应结束；已取样品仍须独立终止。','reaction')
  if(command==='event'){
   const event=s.timelineEvents.filter(e=>e.runId===run.id&&['due','in_progress'].includes(e.status)).sort((a,b)=>a.dueAtMs-b.dueAtMs||a.sameTimeOrder-b.sameTimeOrder)[0]
   if(!event||(event.type==='endpoint'?event.targetId!==run.id:event.targetId!==container?.id))return fail('没有对应当前组的到期操作。')
   if(['feed','enzyme_feed'].includes(event.type)&&event.actionSpecification.lotId!==intent.lotId)return fail('请使用到期计划指定的试剂批次。')
   return dispatch('timeline.execute',{eventId:event.id,planVersion:run.planVersion},'已完成当前到期计划操作。')
  }
  if(command==='pump'){
   const event=s.timelineEvents.filter(e=>e.runId===run.id&&['due','in_progress'].includes(e.status)).sort((a,b)=>a.dueAtMs-b.dueAtMs||a.sameTimeOrder-b.sameTimeOrder)[0]
   if(!event||!['feed','enzyme_feed'].includes(event.type)||event.targetId!==container?.id||event.actionSpecification.pumpId!==intent.pumpId)return fail('没有与此泵及当前组匹配的到期补料计划；请先补齐计划与来源依据。','feed-system')
   return dispatch('timeline.execute',{eventId:event.id,planVersion:run.planVersion},'到期补料已成功记账。','feed-system')
  }
  if(!sample)return fail('请先按编号选择当前组的实际样品。','sample-rack')
  const target='sample:'+sample.id
  if(command==='quench'){
   const protocol=sampleProtocol(structuredClone(sample) as SampleRecord),lot=s.reagentLots.find(l=>l.solvents.some(v=>v.solventId==='methanol'&&v.volumeFraction===1)&&(l.sourceKind==='teaching_fixture')===(run.dataKind==='teaching_fixture'))
   return dispatch('sample.startQuench',{sampleId:sample.id,protocolId:protocol.quenchProtocolId,methanolLotId:protocol.methanolVolumeUl===null?null:lot?.id??null,methanolVolumeUl:protocol.methanolVolumeUl},'已开始样品独立终止；主反应继续运行。',target)
  }
  if(command==='complete_quench')return dispatch('sample.completeQuench',{sampleId:sample.id},'样品终止处理已完成。',target)
  if(command==='sample_speed'||command==='sample_pause')return dispatch('sample.control',{sampleId:sample.id,command:command==='sample_speed'?'speed':sample.processingClock.status==='paused'?'resume':'pause',speed:command==='sample_speed'?120:undefined,reason:'原位样品处理计时'},'已调整独立处理时钟。',target)
  if(command==='process'){
   const required=sampleProtocol(structuredClone(sample) as SampleRecord).requiredSteps,next=required[sample.processingStepIds.length],step=intent.stepType??next
   if(!step)return fail('没有待记录的前处理步骤。',target)
   const p=emptyProcessingParameters();p.note='原位教学流程演练；未提供的参数保持缺失，不默认完全回收。'
   if(step==='filter_0_45um')p.poreSizeUm=.45
   if(step==='methanol_reconstitution')p.solventId='methanol'
   return dispatch('sample.process',{sampleId:sample.id,stepType:step as SampleProcessingKind,parameters:p},'已保存前处理步骤；定量资格仍取决于完整参数。',target)
  }
  if(command==='handoff')return dispatch('sample.handoff',{sampleId:sample.id,confirmReady:true},'样品已按编号交接；请在HPLC点击进样分析。',target)
  if(command==='inject'){
   if(sample.location!=='hplc')return fail('请先将处理完成的样品交接至HPLC进样盘。',target)
   const signal=s.rawChromatograms.filter(r=>r.runId===run.id&&r.sampleId===sample.id).at(-1),peak=signal?.peaks.find(p=>p.peakArea!==null)
   const curves=signal&&peak?s.calibrations.filter((c,i,all)=>!all.slice(i+1).some(n=>n.id===c.id)).filter(c=>c.methodId===signal.methodId&&c.analyteId===peak.analyteId&&(c.sourceKind==='teaching_fixture')===(run.dataKind==='teaching_fixture')):[]
   const calibration=curves.findLast(c=>c.approvalStatus==='approved')??null
   const id='scene-inject:'+run.planVersion+':'+curves.map(c=>c.id+'@'+c.version+':'+c.approvalStatus).join('|')+':'+sample.id+':'+(signal?.id??'none')+':'+(signal?.version??0)+':'+(calibration?.id??'none')+':'+(calibration?.version??0)+':'+(s.sampleLedgers.find(l=>l.id===sample.ledgerId)?.revision??0)
   if(!signal||!peak){
    draft.report='缺少原始信号或可用峰信息，峰面积和浓度均不可显示；请核对数据与匹配标曲。'
    return dispatch('analysis.gap',{sampleId:sample.id,category:'signal',description:draft.report},draft.report,'hplc',id)
   }
   draft.report=calibration?'已提交已有信号的定量资格检查；详见样品分析记录。':'缺失标曲，仅显示已导入峰面积 '+peak.peakArea+' '+signal.peakAreaUnit+'；浓度为—。'
   return dispatch('analysis.calculate',{signalId:signal.id,peakId:peak.id,calibrationId:calibration?.id??null},draft.report,'hplc',id)
  }
  return fail('当前步骤不支持此操作。')
 }
 return{perform,getView():InSceneView{
  const {s,ctx,run,key,draft,transfer,container}=current(),selected=options.getSelectedEntity()
  const lotId=transfer.pending?.lotId??currentAdditionLot(s,ctx,sourceEntity(s,ctx,selected,draft))?.id??null
  if(!transfer.pending&&draft.volumeLotId!==lotId){draft.volume=null;draft.volumeLotId=null}
  const shownVolume=transfer.pending?.volumeUl??(draft.volumeLotId===lotId?draft.volume:null)
  const volumes=lotId?createAdditionPresets(s,ctx,lotId,'scene-display').map(p=>p.volumeUl):[]
  const samples=s.samples.filter(v=>v.runId===ctx.runId&&v.groupId===ctx.groupId&&v.collectedAtMs!==null)
  const due=s.timelineEvents.filter(e=>e.runId===run.id&&['due','in_progress'].includes(e.status)).sort((a,b)=>a.dueAtMs-b.dueAtMs||a.sameTimeOrder-b.sameTimeOrder)[0]
  const requestedSampleId=options.getSelectedSampleId()
  const selectedSampleId=samples.some(sample=>sample.id===requestedSampleId)?requestedSampleId:samples.at(-1)?.id??null
  const signal=s.rawChromatograms.findLast(r=>r.runId===run.id&&r.sampleId===selectedSampleId)
  const result=s.analysisResults.findLast(r=>r.runId===run.id&&r.sampleId===selectedSampleId)
  const peak=signal?.peaks.find(p=>p.peakArea!==null)
  let report='尚无当前样品进样结果'
  if(signal){
   if(result?.status==='stale')report='原结果已过期，请重新进样检查；浓度为—。'
   else if(result&&result.signalId===signal.id&&result.signalVersion===signal.version){
    const value=result.injectionResult
    if(value.status==='known'&&value.value!==null){
     const source=signal.sourceKind==='teaching_fixture'?'教学数据':signal.sourceKind==='observation'?'观测数据':signal.sourceKind==='literature'?'文献数据':'参考数据'
     report='进样液浓度 '+value.value+' '+value.unit+'（'+source+'）；原反应浓度须另行核验前处理依据。'
    }else report=(result.calibrationId===null?'缺失标曲，':'定量资格未满足，')+(peak?'仅显示已导入峰面积 '+peak.peakArea+' '+signal.peakAreaUnit:'无可用峰面积')+'；浓度为—。'
   }else report='已有导入数据，请点击进样分析核对当前资格；浓度为—。'
  }else if(s.analysisEvidenceGaps.some(g=>g.runId===run.id&&g.sampleId===selectedSampleId&&g.category==='signal'))report='缺少原始信号或可用峰信息，峰面积和浓度均不可显示；请核对数据与匹配标曲。'
  const resetIndex=s.operationHistory.findLastIndex(o=>o.action.runId===run.id&&o.action.type==='run.reset')
  const condition=s.operationHistory.slice(resetIndex+1).findLast(o=>o.result.accepted&&o.action.runId===run.id&&o.action.type==='sop.conditions'&&typeof o.action.payload==='object'&&o.action.payload!==null&&'groupId' in o.action.payload&&o.action.payload.groupId===ctx.groupId)?.action.payload
  const saved=typeof condition==='object'&&condition!==null?condition as Readonly<Record<string,unknown>>:null
  const matches=!!saved&&saved.temperatureC===draft.temperature&&saved.ph===draft.ph&&(run.routeMode!=='R3_fermenter'||saved.agitationRpm===draft.rpm)
  const deviceStatus:InSceneView['deviceStatus']=run.phase==='running'?(s.clocks.find(c=>c.runId===run.id)?.status==='paused'?'paused':'running'):['finished','aborted'].includes(run.phase)?'finished':matches?'saved':'proposed'
  const lastPump=s.timelineOperations.filter(o=>o.runId===run.id&&['feed','enzyme_feed'].includes(o.type)).at(-1)
  const pumpEvent=lastPump?s.timelineEvents.find(e=>e.executionOperationId===lastPump.id):null
  const liveSaved=['running','finished','aborted'].includes(run.phase)&&!!saved
  const displayTemperature=liveSaved&&typeof saved.temperatureC==='number'?saved.temperatureC:draft.temperature
  const displayPh=liveSaved&&(typeof saved.ph==='number'||saved.ph===null)?saved.ph:draft.ph
  const displayRpm=liveSaved&&(typeof saved.agitationRpm==='number'||saved.agitationRpm===null)?saved.agitationRpm:draft.rpm
  return{...getControlReadiness(s,ctx,draft,sourceEntity(s,ctx,selected,draft),shownVolume),preparation:{tool:draft.tool,tipAttached:draft.tipAttached,tipSourceLotId:draft.tipSourceLotId,openEntityIds:[...draft.openEntityIds]},contextKey:key,visualResetKey:draft.reset,tipVisualId:draft.reset+'|tip-'+draft.tipSequence,pendingLiquid:transfer.pending&&volumes.length?{lotId:transfer.pending.lotId,color:lotLiquidColor(s.reagentLots.find(l=>l.id===transfer.pending!.lotId)),volumeUl:transfer.pending.volumeUl,scaleUl:Math.max(...volumes)}:undefined,tipAttached:draft.tipAttached,deviceStatus,pumpOperation:lastPump&&typeof pumpEvent?.actionSpecification.pumpId==='string'?{id:lastPump.id,pumpId:pumpEvent.actionSpecification.pumpId}:null,phase:run.phase,enabled:transfer.enabled,routeMode:run.routeMode,selectedEntity:selected,selectedLotId:lotId,selectedSampleId,volumeUl:shownVolume,volumes,temperatureC:displayTemperature,ph:displayPh,rpm:displayRpm,pending:!!transfer.pending,placed:transfer.placed,retrievedLotIds:transfer.retrieved,dueEventLotId:due&&due.targetId===container?.id&&typeof due.actionSpecification.lotId==='string'?due.actionSpecification.lotId:null,dueEventType:due&&(due.type==='endpoint'?due.targetId===run.id:due.targetId===container?.id)?due.type:null,duePumpId:typeof due?.actionSpecification.pumpId==='string'?due.actionSpecification.pumpId:null,report,
   samples:samples.map((sample,i)=>({id:sample.id,label:'样品 '+String(i+1).padStart(2,'0'),status:sample.status,location:sample.location,fraction:sample.volumeUl.value===null?null:sample.volumeUl.value/sample.capacityUl,quenchElapsedMs:sample.quenchTimer?Math.max(0,sample.processingClock.elapsedMs-sample.quenchTimer.startedAtElapsedMs):0,quenchDurationMs:sample.quenchTimer?.durationMs??null,nextStep:sampleProtocol(structuredClone(sample) as SampleRecord).requiredSteps[sample.processingStepIds.length]??null}))}
 }}
}
