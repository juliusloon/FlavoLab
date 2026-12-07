import {validateTeachingPlanStart} from '../lab/teachingPlan.ts'
import { hasGuidedSop, validateSopStart, SOP_INCOMPLETE } from '../lab/sop.ts'
import type { DeepReadonly, LabSnapshot } from '../lab/types.ts'
import { createEntityRegistry } from './entityRegistry.ts'

export interface SelectionState {
  entityId: string | null
  runId: string
  groupId: string
}
export interface ActionDescriptor {
  id: string
  label: string
  enabled: boolean
  disabledReason?: string
}
export function getAvailableActions(snapshot:DeepReadonly<LabSnapshot>,selection:SelectionState):ActionDescriptor[]{
  const entity=createEntityRegistry().resolve(snapshot,selection,selection.entityId)
  const run=snapshot.runs.find(r=>r.id===selection.runId)
  if(!entity||!run)return[]
  const container=snapshot.containers.find(c=>c.id===entity.containerId&&c.runId===run.id)
  const editing=['assembling','configuring'].includes(run.phase)
  const phaseReason=run.phase==='draft'?'先开始装配':run.phase==='running'?'运行中请使用时间轴计划操作':'当前阶段不允许装配修改'
  const action=(id:string,label:string,enabled:boolean,reason:string):ActionDescriptor=>({id,label,enabled,...(!enabled?{disabledReason:reason}:{})})
  const ownSamples=snapshot.samples.filter(s=>s.runId===run.id&&s.groupId===selection.groupId&&s.collectedAtMs!==null&&
    !['invalid','exhausted'].includes(s.status))
  if(entity.kind==='hplc')return[
    action('hplc.samples','选择当前组样品',ownSamples.length>0,'当前组尚无实际样品，请先取样'),
    action('hplc.method','核对分析方法',true,''),
    action('hplc.injection','进样 / 数据导入入口',ownSamples.some(s=>snapshot.analysisHandoffs.some(h=>h.sampleId===s.id)),
      '先完成样品流程并按编号交给HPLC'),
  ]
  if(entity.kind==='sample_rack')return[
    action('samples.open','查看 / 处理样品',true,''),
    action('samples.plan','计划取样',!['finished','aborted'].includes(run.phase)&&!!container,'需要未结束实验的源容器'),
  ]
  if(entity.kind==='reagent')return[
    action('reagent.choose','选择此试剂',editing&&!!container,container?phaseReason:'先填写当前组的反应体积与器材'),
    action('timeline.open','查看计划用量',run.phase==='running','启动实验后查看到期计划操作'),
  ]
  if(entity.kind==='equipment')return[
    action('conditions.open','记录设备与条件',editing,phaseReason),
    action('timeline.open','查看独立时间轴',true,''),
    action('camera.reset','相机复位',true,''),
  ]
  const lots=snapshot.reagentLots.some(l=>(l.sourceKind==='teaching_fixture')===(run.dataKind==='teaching_fixture'))
  const clock=snapshot.clocks.find(c=>c.runId===run.id)
  const guided = hasGuidedSop(snapshot, run.id)
  const startIssues = guided ? [...validateSopStart(snapshot, run),...validateTeachingPlanStart(snapshot,run)] : []
  return[
    ...(run.phase==='draft'?[action('assembly.begin','开始装配',true,'')]:[]),
    action('reaction.add','加样',editing&&!!container&&lots,!container?'先填写反应体积与器材':!lots?'未登记当前数据类型的母液':phaseReason),
    action('reaction.mix','记录混匀',editing&&!!container&&(container.nominalVolumeUl.value??0)>0,!editing?phaseReason:'当前容器体积为零或未知'),
    action('reaction.place','放入设备 / 设置条件',editing,phaseReason),
    ...(run.phase==='assembling'?[action('conditions.enter','进入条件设置',true,'')]:[]),
    action('reaction.review','检查启动前提',run.phase==='configuring',run.phase==='ready'?'已审核就绪，可启动':'先进入条件设置阶段'),
    ...(!['running','finished','aborted'].includes(run.phase) ? [action('reaction.start', run.routeMode.startsWith('R3_') ? '启动培养' : '启动反应', run.phase === 'ready' && startIssues.length === 0,
      guided && startIssues.length ? startIssues[0]?.message??SOP_INCOMPLETE : '请先完成配制并核对启动条件')] : []),
    action('timeline.open','操作与取样计划',true,''),
    ...(run.phase==='running'?[
      action('samples.open','取样与处理',true,''),
      action('clock.toggle',clock?.status==='paused'?'继续虚拟时间':'暂停虚拟时间',clock?.status!=='finished','时钟已结束'),
    ]:[]),
  ]
}
export function createSelectionController(options:{
  getSnapshot:()=>DeepReadonly<LabSnapshot>
  initialContext:{runId:string;groupId:string}
  highlightObject:(name:string|null)=>void
}){
  const registry=createEntityRegistry()
  let state:SelectionState={...options.initialContext,entityId:'reaction'}
  const listeners=new Set<()=>void>()
  let disposed=false
  function emit():void{
    if(disposed)return
    const entity=registry.resolve(options.getSnapshot(),state,state.entityId)
    options.highlightObject(entity?.sceneObjectName??null)
    for(const listener of [...listeners])listener()
  }
  function selectEntity(entityId:string|null):void{
    if(disposed)return
    state={...state,entityId:entityId===null?null:registry.resolve(options.getSnapshot(),state,entityId)?.id??null}
    emit()
  }
  return{
    getSnapshot:():SelectionState=>({...state}),
    selectEntity,
    setContext(context:{runId:string;groupId:string}):void{
      const snapshot=options.getSnapshot()
      if(!snapshot.groups.some(g=>g.id===context.groupId&&g.runId===context.runId))throw new TypeError('对象选择的实验/组别不匹配')
      if(context.runId===state.runId&&context.groupId===state.groupId)return
      const next={...state,...context}
      state={...next,entityId:registry.resolve(snapshot,next,next.entityId)?.id??'reaction'}
      emit()
    },
    selectSceneObject(name:string):void{
      const entity=registry.fromSceneObject(options.getSnapshot(),state,name)
      if(entity)selectEntity(entity.id)
    },
    subscribe(listener:()=>void){
      listeners.add(listener)
      return()=>{listeners.delete(listener)}
    },
    refresh():void{
      if(state.entityId&&!registry.resolve(options.getSnapshot(),state,state.entityId)){
        state={...state,entityId:'reaction'}
        emit()
      }
    },
    dispose(){
      disposed=true
      listeners.clear()
      options.highlightObject(null)
    },
  }
}
