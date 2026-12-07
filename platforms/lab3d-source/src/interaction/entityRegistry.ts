import { selectableLots } from '../lab/sop.ts'
import { isEditingPhase } from '../lab/guards.ts'
import type { DeepReadonly, LabSnapshot, RouteMode } from '../lab/types.ts'

export interface EntityContext { runId: string; groupId: string }
export interface LabEntity extends EntityContext {
  id: string
  kind: 'reaction' | 'equipment' | 'hplc' | 'sample_rack' | 'reagent' | 'tool' | 'consumable'
  label: string
  icon: string
  sceneObjectName: string
  containerId: string | null
  lotId: string | null
}
export function reactionObjectName(mode:RouteMode):string{
  return mode.startsWith('R1_')?'R1_standard_tube':mode==='R2_hydrolysis'?'R2_10ml_tube':
    mode==='R3_shake_flask'?'R3_flask':'R3_fermenter_group'
}
export function equipmentObjectName(mode:RouteMode):string{
  return mode.startsWith('R1_')?'R1_incubator':mode==='R2_hydrolysis'?'R2_water_bath':
    mode==='R3_shake_flask'?'R3_shaker':'R3_fermenter_group'
}
export function deviceIdForRoute(mode:RouteMode):string{
  if(mode.startsWith('R1_'))return 'R1_incubator'
  if(mode==='R2_hydrolysis')return 'R2_water_bath'
  if(mode==='R3_shake_flask')return 'R3_shaker'
  return 'R3_fermenter_control_cabinet'
}
export function createEntityRegistry(){
  function list(snapshot:DeepReadonly<LabSnapshot>,context:EntityContext):LabEntity[]{
    const run=snapshot.runs.find(r=>r.id===context.runId)
    const group=snapshot.groups.find(g=>g.id===context.groupId&&g.runId===context.runId)
    if(!run||!group)return[]
    // 共享物理模型仅代表所选组的主源；平行管在样品面板中保留各自身份。
    const container=snapshot.containers.find(c=>c.runId===run.id&&c.groupId===group.id&&
      !snapshot.parallelSources.some(p=>p.containerId===c.id))
    const base={...context,containerId:container?.id??null,lotId:null}
    const entities:LabEntity[]=[
      {...base,id:'pipette',kind:'tool',label:'当前移液／加液工具',icon:'⌁',sceneObjectName:'adjustable_pipette'},
      {...base,id:'tip-box',kind:'consumable',label:'洁净耗材',icon:'▦',sceneObjectName:'pipette_tip_box'},
      {...base,id:'reaction',kind:'reaction',label:run.routeMode.startsWith('R3_')?'反应容器':'反应管',icon:'🧪',sceneObjectName:reactionObjectName(run.routeMode)},
      {...base,id:'equipment',kind:'equipment',label:run.routeMode.startsWith('R1_')?'恒温设备':run.routeMode==='R2_hydrolysis'?'水浴设备':'培养设备',icon:'⚙',sceneObjectName:equipmentObjectName(run.routeMode)},
      {...base,id:'sample-rack',kind:'sample_rack',label:'样品架',icon:'▦',sceneObjectName:'sample_rack'},
      {...base,id:'hplc',kind:'hplc',label:'HPLC分析台',icon:'▥',sceneObjectName:'HPLC_machine'},
    ]
    const editing=isEditingPhase(run.phase)
    const dueLots=new Set(snapshot.timelineEvents.filter(e=>e.runId===run.id&&['due','in_progress'].includes(e.status))
      .map(e=>e.actionSpecification.lotId))
    const needsMethanol=snapshot.samples.some(s=>s.runId===run.id&&s.groupId===group.id&&s.status==='collected'&&s.routeMode==='R1_standard')
    for(const lot of selectableLots(snapshot,run.id)){
      if((lot.sourceKind==='teaching_fixture')!==(run.dataKind==='teaching_fixture'))continue
      if(!editing&&!dueLots.has(lot.id)&&!(needsMethanol&&lot.solvents.some(s=>s.solventId==='methanol')))continue
      entities.push({...base,id:'reagent:'+lot.id,kind:'reagent',lotId:lot.id,icon:'◉',
        label:lot.reagentId,sceneObjectName:'reagent_tray'})
    }
    return entities
  }
  return{
    list,
    resolve(snapshot:DeepReadonly<LabSnapshot>,context:EntityContext,entityId:string|null):LabEntity|null{
      return list(snapshot,context).find(e=>e.id===entityId)??null
    },
    fromSceneHit(snapshot:DeepReadonly<LabSnapshot>,context:EntityContext,hit:{userData?:Record<string,unknown>;parent?:unknown}):LabEntity|null{
      for(let node:typeof hit|null=hit;node;){
        const id=node.userData?.entityId
        if(typeof id==='string'){const entity=list(snapshot,context).find(e=>e.id===id);if(entity)return entity}
        node=node.parent&&typeof node.parent==='object'?node.parent as typeof hit:null
      }
      return null
    },
    fromSceneObject(snapshot:DeepReadonly<LabSnapshot>,context:EntityContext,name:string):LabEntity|null{
      const matches=list(snapshot,context).filter(e=>e.sceneObjectName===name)
      return matches.length===1?matches[0]:null
    },
  }
}
