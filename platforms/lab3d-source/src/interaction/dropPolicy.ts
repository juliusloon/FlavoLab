import type {InSceneIntent,InSceneView,ControlAvailability} from './inSceneTypes.ts'
import type {DeepReadonly,LabSnapshot,SampleRecord,WorkbenchContext,ContainerLedger,SampleProcessingStep} from '../lab/types.ts'
import {sampleProtocol,validateSampleForAnalysis} from '../lab/samples.ts'
export type DropDecision={kind:'reject';message:string}|{kind:'select';entityId:string;message:string}|{kind:'intent';intent:InSceneIntent;message:string}
export function candidateReagent(view:InSceneView,id:string){
 return id.startsWith('reagent:')&&(view.guidance?.recommendedLotIds??(view.selectedLotId?[view.selectedLotId]:[])).includes(id.slice(8))
}
export function resolveDrop(view:InSceneView,source:string,target:string|null,enzyme=false):DropDecision{
 const reject=(message:string):DropDecision=>({kind:'reject',message})
 const intent=(value:InSceneIntent,message:string):DropDecision=>({kind:'intent',intent:{...value,contextKey:view.contextKey},message})
 const check=(name:keyof NonNullable<InSceneView['controlAvailability']>,fallback:boolean)=>view.controlAvailability?.[name]??{enabled:fallback,reason:'请先完成本步准备。'}
 if(!view.enabled)return reject('请先开始原位操作练习，已有记录保留。')
 const editing=['assembling','configuring'].includes(view.phase),handling=editing||view.phase==='ready'
 if(source==='pipette'){
  if(target==='tip-box'){
   if(!editing||view.pending)return reject('请在配制阶段排液或弃液后，再装枪头。')
   return intent({kind:'tip',command:view.tipAttached?'replace':'attach'},'装枪头／换枪头（教学示意）')
  }
  if(target==='reaction'){
   const c=check('dispense',editing&&view.pending);return c.enabled?intent({kind:'command',command:'dispense'},'排液入本组反应管'):reject(c.reason??'请先吸液；待排液依据变化时先弃液。')
  }
  if(target?.startsWith('reagent:')){
   if(!candidateReagent(view,target)||view.selectedLotId!==target.slice(8))return reject('请先选择本步当前批次及移液量，再移到该试剂吸液。')
   if(enzyme&&view.routeMode.startsWith('R1_')&&!view.retrievedLotIds.includes(target.slice(8)))return reject('请先从冰盒取用本步酶液。')
   const c=check('aspirate',editing&&!view.pending&&view.volumeUl!==null);return c.enabled?intent({kind:'drop',entityId:source,targetId:target},'吸取当前批次试剂'):reject(c.reason??'请先选择量程，或排液／弃液。')
  }
  return reject('请把移液器移到当前试剂、反应管或枪头盒的光圈。')
 }
 if(source.startsWith('reagent:')){
  if(!handling||view.pending||!candidateReagent(view,source))return reject('当前试剂不属于本步可拖候选，或移液器仍待排液。')
  const cold=enzyme&&view.routeMode.startsWith('R1_')&&!view.retrievedLotIds.includes(source.slice(8))
  if(cold)return target==='workspace'&&editing?intent({kind:'command',command:'retrieve',lotId:source.slice(8)},'从冰盒取用酶液'):reject('请先把酶管移到冰盒旁的光圈，再用移液器吸液。')
  if(['pipette','reaction','workspace'].includes(target??''))return{kind:'select',entityId:source,message:'已选择本步试剂；请选量程并用移液器吸液，尚未加入。'}
  return reject('试剂瓶不能直接倾倒或放入设备；请移到移液器或反应管旁选择试剂。')
 }
 if(source==='reaction'){
  if(target==='inoculation'&&editing&&view.routeMode.startsWith('R3_')&&view.guidance?.smallStepId==='inoculate')return intent({kind:'command',command:'inoculate'},'核对并记录教学接种身份（细胞量待确认）')
  if(target==='equipment'&&!view.placed){const c=check('place',false);return c.enabled?intent({kind:'command',command:'place'},'放入本组设备'):reject(c.reason??'请先完成加样与混匀，再放入设备。')}
  return reject('请按本步指引将容器移到对应工位；已放置的容器无需重复放置。')
 }
 if(source.startsWith('sample:')){
  const sample=view.samples.find(s=>'sample:'+s.id===source),action=target==='quench'?'quench':target==='prep-station'||target==='filter'?'process':target==='hplc'?'handoff':null
  if(!sample||!action)return reject('请把所选样品移到终止、前处理或HPLC光圈。')
  if(target==='filter'&&sample.nextStep!=='filter_0_45um')return reject('请先完成终止、提取、冻干和复溶，再过滤。')
  const c=sample.dropActions?.[action]
  if(!c?.enabled)return reject(c?.reason??'请先按样品编号核对处理链与所需依据。')
  return intent({kind:'command',command:action,sampleId:sample.id, ...(target==='filter'?{stepType:'filter_0_45um' as const}:{})},action==='quench'?'开始样品独立终止':action==='process'?'记录下一项前处理':'按编号交接至HPLC')
 }
 return reject('当前对象只供查看，请拖动本步候选器材。')
}
/** Pure per-sample affordances, never dispatches and never changes qualification. */
export function sampleDropActions(s:DeepReadonly<LabSnapshot>,ctx:WorkbenchContext,id:string):Partial<Record<'quench'|'process'|'handoff',ControlAvailability>>{
 const sample=s.samples.find(v=>v.id===id&&v.runId===ctx.runId&&v.groupId===ctx.groupId)
 if(!sample)return{}
 const copy=structuredClone(sample) as SampleRecord,p=sampleProtocol(copy),ledger=s.sampleLedgers.find(l=>l.id===sample.ledgerId)
 const flow=validateSampleForAnalysis(copy,structuredClone(ledger) as ContainerLedger|undefined,structuredClone(s.sampleProcessingSteps) as SampleProcessingStep[])
 const editable=!['planned','invalid','exhausted'].includes(sample.status)&&sample.location!=='hplc'
 return{
  quench:{enabled:editable&&sample.status==='collected'&&p.quenchProtocolId!=='unknown',reason:'请确认当前样品的终止协议；缺失参数保持待确认。'},
  process:{enabled:editable&&['quenched','processing'].includes(sample.status)&&!!p.requiredSteps[sample.processingStepIds.length],reason:'请先完成终止并按顺序前处理。'},
  handoff:{enabled:editable&&flow.flowReady,reason:'样品终止或前处理尚未完成，请按顺序处理后再交接。'},
 }
}
