import type {DeepReadonly,LabSnapshot,WorkbenchContext,StepAssessment,SampleAnalysisAssessment,SampleRecord} from '../lab/types.ts'
import {getSopDefinition} from '../lab/sopDefinitions.ts'
import {getSopProgress,hasGuidedSop,rolesForLot} from '../lab/sop.ts'
import {acceptedRunHistory,getTeachingPlan,requiredGroupIds,requiredSampleEvents,validateTeachingPlanStart} from '../lab/teachingPlan.ts'
import {validateSampleForAnalysis} from '../lab/samples.ts'
import {analysisIsFresh,buildProcessingLedger,evaluateAnalysisCapabilities} from '../lab/analysis.ts'
const record=(v:unknown):v is Readonly<Record<string,unknown>>=>v!==null&&typeof v==='object'&&!Array.isArray(v)
export function flowStepIds(mode:Parameters<typeof getSopDefinition>[0]):string[]{return[...getSopDefinition(mode).steps.map(s=>s.id),'start','sampling','processing','analysis']}
function collectedRequired(s:DeepReadonly<LabSnapshot>,runId:string){
 const history=acceptedRunHistory(s,runId)
 return requiredSampleEvents(s,runId).flatMap(e=>{
  const op=s.timelineOperations.find(o=>o.id===e.executionOperationId&&o.runId===runId&&o.type==='sample'&&o.targetId===e.targetId)
  if(e.status!=='completed'||!op||!history.some(h=>h.action.id===op.id&&h.action.type==='timeline.execute'&&record(h.action.payload)&&h.action.payload.eventId===e.id))return[]
  const sample=s.samples.find(p=>p.id===e.actionSpecification.sampleId&&p.timelineEventId===e.id&&p.runId===runId&&p.parentSampleId===null&&
   p.collectionOperationId===op.id&&p.sourceContainerId===e.targetId&&p.collectedAtMs===op.executedAtMs&&p.plannedAtMs===e.dueAtMs&&p.collectedPlanVersion===op.planVersion)
  return sample?[{event:e,sample}]:[]
 })
}
// Each planned root remains independent. Splits are traced by identity, not 3D location.
function analysisSamples(s:DeepReadonly<LabSnapshot>,runId:string):DeepReadonly<SampleRecord>[]{
 const result:DeepReadonly<SampleRecord>[]=[]
 const descendants=(id:string):void=>{
  const children=s.samples.filter(v=>v.parentSampleId===id&&v.runId===runId)
  if(children.length){for(const child of children)descendants(child.id)}
  else{const own=s.samples.find(v=>v.id===id);if(own)result.push(own)}
 }
 for(const {sample}of collectedRequired(s,runId))descendants(sample.id)
 return result
}
export function assessAnalysis(s:DeepReadonly<LabSnapshot>,runId:string):SampleAnalysisAssessment[]{
 const history=acceptedRunHistory(s,runId),copy=structuredClone(s) as LabSnapshot
 return analysisSamples(s,runId).map(readonlySample=>{
  const sample=copy.samples.find(p=>p.id===readonlySample.id)!,ledger=copy.sampleLedgers.find(l=>l.id===sample.ledgerId)
  const signal=copy.rawChromatograms.findLast(r=>r.sampleId===sample.id&&r.runId===runId),peak=signal?.peaks.find(p=>p.peakArea!==null)
  const curves=copy.calibrations.filter((c,i,all)=>!all.slice(i+1).some(n=>n.id===c.id))
  const curve=curves.findLast(c=>c.approvalStatus==='approved'&&c.methodId===signal?.methodId&&c.analyteId===peak?.analyteId&&
   (c.sourceKind==='teaching_fixture')===(sample.sourceKind==='teaching_fixture'))??null
  const caps=evaluateAnalysisCapabilities({sample,signal:signal??null,peakId:peak?.id??null,calibration:curve,
   processingLedger:buildProcessingLedger(copy,sample.id,peak?.analyteId??''),handedOff:copy.analysisHandoffs.some(h=>h.sampleId===sample.id),
   currentSampleLedgerRevision:ledger?.revision??null})
  const result=copy.analysisResults.findLast(r=>r.runId===runId&&r.sampleId===sample.id)
  const resultOp=result?history.find(o=>'analysis:'+o.action.id===result.id&&o.action.type==='analysis.calculate'):undefined
  const gaps=copy.analysisEvidenceGaps.filter(g=>g.runId===runId&&g.sampleId===sample.id&&history.some(o=>'gap:'+o.action.id===g.id&&o.action.type==='analysis.gap'))
  const fresh=!!result&&!!resultOp&&analysisIsFresh(copy,result)
  const status:SampleAnalysisAssessment['status']=result&&!fresh?'stale':
   fresh&&result.injectionResult.status==='known'&&result.injectionResult.value!==null?'result_available':
   caps.canQuantifyInjection?'qualified':gaps.length||fresh?'evidence_gap_recorded':'not_reviewed'
  return{sampleId:sample.id,status,canShowSignal:caps.canShowSignal,canQuantifyInjection:status==='stale'?false:caps.canQuantifyInjection,
   canBackCalculateReaction:status==='stale'?false:caps.canBackCalculateReaction,sourceKind:sample.sourceKind,
   evidenceIds:[...gaps.map(g=>g.id),...(fresh&&result?[result.id]:[])],
   missingReasons:status==='stale'?['原结果依赖已变化，请重新计算。']:caps.blockers.map(i=>i.message)}
 })
}
export function assessWorkflow(s:DeepReadonly<LabSnapshot>,ctx:WorkbenchContext):StepAssessment[]{
 const run=s.runs.find(r=>r.id===ctx.runId),group=s.groups.find(g=>g.id===ctx.groupId&&g.runId===ctx.runId)
 if(!run||!group)return[]
 const definitions=getSopDefinition(run.routeMode),history=acceptedRunHistory(s,run.id),enrolled=hasGuidedSop(s,run.id)
 const progress=getSopProgress(s,ctx),plan=getTeachingPlan(s,run.id),startIssues=validateTeachingPlanStart(s,run)
 const selected=requiredGroupIds(s,run),events=s.timelineEvents.filter(e=>e.runId===run.id&&plan?.plan.requiredEventIds.includes(e.id))
 const requiredSamples=requiredSampleEvents(s,run.id),collected=collectedRequired(s,run.id),collectedIds=new Set(collected.map(v=>v.event.id))
 const started=history.find(o=>o.action.type==='run.transition'&&record(o.action.payload)&&o.action.payload.nextPhase==='running')
 const primaryContainers=s.containers.filter(c=>c.runId===run.id&&c.groupId===group.id&&!s.parallelSources.some(p=>p.containerId===c.id))
 const isOwn=(p:unknown)=>record(p)&&(p.groupId===group.id||primaryContainers.some(c=>c.id===p.containerId))
 const raw:StepAssessment[]=definitions.steps.map(step=>{
  const progressStep=progress.steps.find(p=>p.id===step.id),key='sop:'+group.id+':'+step.id
  const ops=history.filter(o=>isOwn(o.action.payload)&&(step.id==='conditions'?o.action.type==='sop.conditions':
   step.id==='cells'?o.action.type==='sop.inoculation':o.action.type==='ledger.add'&&record(o.action.payload)&&
    s.reagentLots.some(l=>l.id===(o.action.payload as Readonly<Record<string,unknown>>).lotId&&rolesForLot(l).some(role=>step.roles.includes(role)))))
  const skipped=enrolled&&(progressStep?.status==='skipped'||plan?.plan.status==='confirmed'&&!selected.includes(group.id))
  const requiredRoles=definitions.requirements.filter(r=>step.roles.includes(r.role)&&(group.kind==='complete'||!r.enzymeId)).map(r=>r.role)
  const roleProofs=requiredRoles.every(role=>ops.some(o=>record(o.action.payload)&&s.reagentLots.some(l=>l.id===(o.action.payload as Readonly<Record<string,unknown>>).lotId&&rolesForLot(l).includes(role))))
  const complete=enrolled&&progressStep?.status==='complete'&&ops.length>0&&(step.id==='conditions'||step.id==='cells'||roleProofs)
  return{stepId:step.id,status:skipped?'skipped':complete?'completed':progress.current?.id===step.id?'active':'available',
   requiredEvidenceIds:skipped?[]:[key],satisfiedEvidenceIds:complete?[key,...ops.map(o=>o.action.id)]:[],
   missingReasons:skipped||complete?[]:progress.current?.id===step.id?progress.missing:['请先完成当前课程步骤。']}
 })
 raw.push({stepId:'start',status:started?'completed':startIssues.length?'blocked':'available',requiredEvidenceIds:['run:'+run.id+':started'],
  satisfiedEvidenceIds:started?['run:'+run.id+':started',started.action.id]:[],missingReasons:started?[]:startIssues.map(i=>i.message)})
 const requiredEventKeys=events.map(e=>'event:'+e.id),successfulEvents=events.filter(e=>e.type==='sample'?collectedIds.has(e.id):
  e.status==='completed'&&s.timelineOperations.some(o=>o.id===e.executionOperationId&&o.runId===run.id&&o.targetId===e.targetId&&o.type===e.type&&
   history.some(h=>h.action.id===o.id&&h.action.type==='timeline.execute'&&record(h.action.payload)&&h.action.payload.eventId===e.id)))
 const samplingMissing=[...(!plan||plan.plan.status!=='confirmed'?['请先确认必需样品与操作计划。']:[]),
  ...(plan&&plan.plan.planVersion!==run.planVersion?['当前操作计划已过期，请核对。']:[]),
  ...events.filter(e=>!successfulEvents.some(v=>v.id===e.id)).map(e=>e.status==='skipped'||e.status==='missed'?'必需任务已跳过或错过，保留偏差，不计完成。':
   (e.type==='sample'?'尚未取得本计划的必需样品':'尚未成功执行必需投料或终点任务')+'（'+String(e.actionSpecification.label??'计划任务')+'）。'),
  ...(!requiredSamples.length?['本次计划尚未明确必需取样点。']:[])]
 raw.push({stepId:'sampling',status:samplingMissing.length?'active':'completed',requiredEvidenceIds:requiredEventKeys,
  satisfiedEvidenceIds:successfulEvents.map(e=>'event:'+e.id),missingReasons:[...new Set(samplingMissing)]})
 const targets=analysisSamples(s,run.id),copy=structuredClone(s) as LabSnapshot
 const descendsFrom=(id:string,ancestor:string):boolean=>{const visited=new Set<string>();let current:string|null=id;while(current&&!visited.has(current)){if(current===ancestor)return true;visited.add(current);current=s.samples.find(p=>p.id===current)?.parentSampleId??null}return false}
 const processed=targets.filter(sample=>{
  const own=copy.samples.find(v=>v.id===sample.id)!,q=validateSampleForAnalysis(own,copy.sampleLedgers.find(l=>l.id===sample.ledgerId),copy.sampleProcessingSteps)
  return q.flowReady&&history.some(o=>o.action.type==='sample.completeQuench'&&record(o.action.payload)&&
   typeof o.action.payload.sampleId==='string'&&descendsFrom(sample.id,o.action.payload.sampleId))
 })
 const processingMissing=[...(collected.length<requiredSamples.length||!requiredSamples.length?['必需样品尚未全部取得；额外取样不能替代计划样品。']:[]),
  ...targets.filter(p=>!processed.some(v=>v.id===p.id)).map(()=> '尚有必需样品未完成独立终止与规定前处理；缺失协议不得套用其他路线。')]
 raw.push({stepId:'processing',status:processingMissing.length?'blocked':'completed',requiredEvidenceIds:requiredSamples.map(e=>'processed:'+String(e.actionSpecification.sampleId)),
  satisfiedEvidenceIds:collected.filter(v=>{const branch=targets.filter(p=>descendsFrom(p.id,v.sample.id));return branch.length>0&&branch.every(p=>processed.some(q=>q.id===p.id))}).map(v=>'processed:'+v.sample.id),missingReasons:[...new Set(processingMissing)]})
 const analyses=assessAnalysis(s,run.id),reviewed=analyses.filter(a=>a.status!=='not_reviewed'&&a.status!=='stale'&&a.evidenceIds.length>0)
 const analysisMissing=[...(collected.length<requiredSamples.length||!requiredSamples.length?['请先取得所有必需样品，分别检查分析资格。']:[]),
  ...analyses.filter(a=>!reviewed.includes(a)).map(a=>a.status==='stale'?'有旧计算需要重新核验，不能用于本轮记录。':'尚有必需样品未记录分析资格检查或证据缺口。')]
 // Completed means every mandatory sample has a recorded review. Qualification/results remain separate.
 raw.push({stepId:'analysis',status:analysisMissing.length?'blocked':'completed',requiredEvidenceIds:requiredSamples.map(e=>'review:'+String(e.actionSpecification.sampleId)),
  satisfiedEvidenceIds:collected.filter(v=>{const branch=targets.filter(p=>descendsFrom(p.id,v.sample.id));return branch.length>0&&branch.every(p=>reviewed.some(q=>q.sampleId===p.id))}).map(v=>'review:'+v.sample.id),missingReasons:[...new Set(analysisMissing)]})
 let previous=true
 return raw.map(a=>{
  const done=a.status==='completed'||a.status==='skipped'
  if(!previous&&!done)a={...a,status:'locked'}
  previous=previous&&done
  return a
 })
}
export function assessStep(s:DeepReadonly<LabSnapshot>,ctx:WorkbenchContext,stepId:string):StepAssessment{
 return assessWorkflow(s,ctx).find(a=>a.stepId===stepId)??{stepId,status:'blocked',requiredEvidenceIds:[],satisfiedEvidenceIds:[],missingReasons:['该步骤不属于当前路线或实验组。']}
}
