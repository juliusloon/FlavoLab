import {registerInteractionDiagnostics} from './interactionDiagnostics.ts'
import {transferToolLabel} from './transferPreparation.ts'
import {operationAnchor,localToolTip} from './operationAnchors.ts'
import {createContainerHandling} from '../scene/containerHandling.ts'
import {renderedCameraBounds} from '../scene/cameraBounds.ts'
import type {AcceptedVisualReceipt} from '../scene/operationFeedback.ts'
import {candidateReagent,resolveDrop} from './dropPolicy.ts'
import {createPipetteFeedback} from '../scene/pipetteFeedback.ts'
import {createDragGuidance,type DragHint} from './dragGuidance.ts'
import {getPresentedControls} from './controlPresentation.ts'
import {devicePresentationText} from '../ui/language.ts'
import * as THREE from 'three'
import type {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import type {InSceneIntent,InSceneView,SceneOutcome} from './inSceneTypes.ts'
import {ensureInteractionLayers,resetDragPosition,createErrorFeedback} from './interactionLayers.ts'
import {createSceneDragging,type DragBinding} from './sceneDragging.ts'
import {createLiveScreen} from '../scene/liveScreen.ts'
import {createSampleModels} from './sampleModels.ts'
import {createPumpFlow} from '../scene/pumpFlow.ts'
import type {RenderAssets} from '../scene/renderAssets.ts'
import {objectIsVisible,pickSceneEntity,type PickTarget} from './scenePicking.ts'
import {isEditingPhase} from '../lab/guards.ts'

export function createInSceneLayer(options:{
 scene:THREE.Scene
 camera:THREE.PerspectiveCamera
 canvas?:HTMLCanvasElement
 orbit?:OrbitControls
 assets:RenderAssets
 onSettled?(receipt:AcceptedVisualReceipt):void
 onDispense?(receipt:AcceptedVisualReceipt,origin?:THREE.Vector3):void
 stockLiquidFor?(id:string):ReturnType<typeof import('../scene/liquidMesh.ts').createProfileLiquid>|undefined
 objectFor(id:string):THREE.Object3D|null
 targets():PickTarget[]
 select(id:string):void
}){
 const handling=createContainerHandling()
 const listeners=new Set<(i:InSceneIntent)=>SceneOutcome>()
 const error=createErrorFeedback()
 const dragVisual=createDragGuidance(options.scene)
 const samples=createSampleModels({scene:options.scene,assets:options.assets,objectFor:id=>options.objectFor(id)})
 const screens=new Map<THREE.Mesh,{screen:ReturnType<typeof createLiveScreen>;original:THREE.Material|THREE.Material[]}>()
 const sliders=new Map<string,{base:THREE.Group;handle:THREE.Mesh;kind:'ph'|'rpm';home:THREE.Vector3}>()
 const flows=new Map<THREE.Object3D,ReturnType<typeof createPumpFlow>>()
 let lastDrop:Record<string,unknown>|null=null
 let view:InSceneView|null=null
 let context=''
 let lastPumpOperation:string|null=null
 let disposed=false
 function objectFor(id:string){return id.startsWith('sample:')?samples.get(id):options.objectFor(id)}
 const pipetteFeedback=createPipetteFeedback({
  pipette:()=>objectFor('pipette')?.getObjectByName('pipette_1')??objectFor('pipette'),
  tipBox:()=>objectFor('tip-box'),
  source:lotId=>objectFor('reagent:'+lotId),
  vessel:()=>objectFor('reaction'),
  target:objectFor,
  toolMode:()=>view?.preparation?.tool??'micropipette',
  onSettled:options.onSettled,
  onDispense:options.onDispense,
  sourceLiquid:options.stockLiquidFor,
  reduced:()=>view?.guidance?.reducedMotion??false
 })
 function emit(intent:InSceneIntent):SceneOutcome{
  if(intent.kind==='page'&&intent.value===0){
   options.canvas?.dispatchEvent(new CustomEvent('lab:volume-editor',{bubbles:true}))
   return{accepted:true,message:'请设置移液量。',targetId:'pipette',ruleIds:[]}
  }
  let result:SceneOutcome={accepted:false,message:'请先开启原位操作练习。',targetId:'reaction',ruleIds:[]}
  for(const listener of [...listeners])result=listener(intent)
  if(!result.accepted){
   const object=objectFor(result.targetId)
   if(object)error.flash(object)
  }
  return result
 }
 function materialScreen(node:THREE.Object3D|undefined,lines:string[]){
  if(!(node instanceof THREE.Mesh))return
  let r=screens.get(node)
  if(!r){
   r={screen:node.name.startsWith('pipette_label_')?createLiveScreen(384,768,'light'):createLiveScreen(),original:node.material}
   screens.set(node,r)
  }
  node.material=r.screen.material
  r.screen.update(lines)
 }
 function presentedControls(){return view?getPresentedControls(view):[]}
 function dropDecision(id:string,target:string|null){
  const enzyme=objectFor(id.startsWith('reagent:')?id:target??'')?.userData.presentation==='enzyme_tube'
  return view?resolveDrop(view,id,target,enzyme):{kind:'reject' as const,message:'请先开始本路线操作练习。'}
 }
 function dropHints(id:string):DragHint[]{
  if(!view?.enabled)return[]
  const hints:DragHint[]=[]
  for(const entity of [...new Set(['reaction','equipment','pipette','tip-box','inoculation','quench','prep-station','filter','hplc',...options.targets().filter(t=>candidateReagent(view!,t.entityId)).map(t=>t.entityId)])]){
   if(entity===id)continue
   const result=dropDecision(id,entity),object=objectFor(entity)
   if(result.kind==='reject'||!object)continue
   object.updateWorldMatrix(true,true)
   const box=renderedCameraBounds([object])
   if(box.isEmpty())continue
   const size=box.getSize(new THREE.Vector3()),point=operationAnchor(object,entity==='tip-box'?'tipDock':'mouth')
   point.y+=0.001
   hints.push({id:entity,point,radius:Math.max(0.018,Math.min(0.15,Math.max(size.x,size.z)*0.45)),label:result.message})
  }
  const workspace=dropDecision(id,'workspace'),object=objectFor(id)
  if(workspace.kind!=='reject'&&object){
   const point=object.getWorldPosition(new THREE.Vector3())
   point.z+=0.18
   hints.push({id:'workspace',point,radius:0.035,label:workspace.message})
  }
  return hints
 }
 function performDrop(id:string,target:string|null):SceneOutcome{
  const result=dropDecision(id,target)
  if(result.kind==='reject'){
   const object=objectFor(id)
   if(object)error.flash(object)
   options.canvas?.dispatchEvent(new CustomEvent('lab:presentation-rejected',{detail:{message:result.message},bubbles:true}))
   return{accepted:false,message:result.message,targetId:id,ruleIds:[]}
  }
  if(result.kind==='select'){
   options.select(result.entityId)
   options.canvas?.dispatchEvent(new CustomEvent('lab:presentation-notice',{detail:{message:result.message},bubbles:true}))
   return{accepted:true,message:result.message,targetId:id,ruleIds:[]}
  }
  if(id!=='pipette'){
   const object=objectFor(id)
   if(object)resetDragPosition(object)
  }
  return emit(result.intent)
 }
 function syncControls(){
  // 仪器本身就是操作界面，不设悬浮的 3D 控制面板；这里只刷新设备屏幕、机柜滑杆与计时。
  if(!view?.enabled){
   for(const slider of sliders.values())slider.base.visible=false
   return
  }
  const eq=objectFor('equipment'),fermenter=view.routeMode==='R3_fermenter'
  const panelSelected=view.selectedEntity==='equipment'
  if(eq){
   const z=fermenter?0.157:view.routeMode==='R3_shake_flask'?0.218:view.routeMode==='R2_hydrolysis'?0.149:0.133
   const screenName=view.routeMode.startsWith('R1_')?'R1_incubator_setpoint':view.routeMode==='R2_hydrolysis'?'R2_bath_label':view.routeMode==='R3_shake_flask'?'R3_shaker_setpoint':'fermenter-control'
   const parts=devicePresentationText(view).split(' · ')
   materialScreen(eq.getObjectByName(screenName),parts.length>4?[parts[0],parts[1]+' · '+parts[2],parts[3],parts[4]]:parts)
   if(fermenter){
    for(const [kind,ypos,min,max,value]of [['ph',0.25,6,8,view.ph??6.5],['rpm',0.18,100,1200,view.rpm??300]] as const){
     let slider=sliders.get(kind)
     if(!slider){
      const base=new THREE.Group()
      base.name='cabinet_'+kind+'_slider'
      base.position.set(0,ypos,z+0.006)
      eq.add(base)
      const track=new THREE.Mesh(new THREE.BoxGeometry(0.22,0.006,0.003),new THREE.MeshStandardMaterial({color:0x7a9e8f,roughness:0.4}))
      base.add(track)
      const handle=new THREE.Mesh(new THREE.BoxGeometry(0.017,0.025,0.010),new THREE.MeshStandardMaterial({color:0xe1f4e9,metalness:0.15,roughness:0.2}))
      handle.name='cabinet_'+kind+'_position'
      handle.userData.nodeRole='position'
      base.add(handle)
      slider={base,handle,kind,home:handle.position.clone()}
      sliders.set(kind,slider)
     }
     if(slider.base.parent!==eq)eq.add(slider.base)
     slider.handle.position.set((value-min)/(max-min)*0.20-0.10,0,0.007)
    }
   }
  }
  for(const slider of sliders.values())slider.base.visible=panelSelected&&fermenter&&!!eq
  const pipette=objectFor('pipette')
  if(pipette){
   const screen=pipette.getObjectByName('pipette_label_0')
   if(screen)screen.userData.guidanceOnly=true
   materialScreen(screen,[view.volumeUl===null?'--':view.volumeUl+' μL',view.pending?'待排液':transferToolLabel(view.preparation?.tool??'micropipette'),'教学示意·非实测'])
  }
  const hplc=objectFor('hplc')
  if(hplc)materialScreen(hplc.getObjectByName('HPLC_screen'),['HPLC · 按编号交接',view.report])
  const sample=view.samples.find(s=>s.id===view!.selectedSampleId),heater=objectFor('quench')
  if(sample&&heater&&sample.status==='quenching'){
   const min=Math.floor(sample.quenchElapsedMs/60000),sec=Math.floor(sample.quenchElapsedMs/1000)%60
   materialScreen(heater.getObjectByName('heater-label'),['100°C · 终止设定',String(min).padStart(2,'0')+':'+String(sec).padStart(2,'0')+' / 30:00','独立流程计时 · 非温度实测'])
  }
 }
 function bindings():DragBinding[]{
  if(!view?.enabled)return[]
  const entries:DragBinding[]=[]
  function add(id:string,object:THREE.Object3D|null){
   if(!object)return
   entries.push({id,base:object,anchor:id==='pipette'?localToolTip(object):undefined,proxy:ensureInteractionLayers(object).position})
  }
  if(['assembling','configuring','ready'].includes(view.phase)){
   const p=objectFor('pipette')
   add('pipette',p?.getObjectByName('pipette_1')??p)
   if(view.routeMode!=='R3_fermenter')add('reaction',objectFor('reaction'))
   for(const target of options.targets())if(candidateReagent(view,target.entityId)&&!view.pending)add(target.entityId,target.object)
  }
  for(const sample of view.samples)add('sample:'+sample.id,samples.get(sample.id))
  for(const slider of sliders.values())if(slider.base.visible&&isEditingPhase(view.phase)&&(view.controlAvailability?.[slider.kind]?.enabled??true)){
   const max=slider.kind==='ph'?8:1200,min=slider.kind==='ph'?6:100
   entries.push({id:'slider:'+slider.kind,base:slider.base,proxy:slider.handle,slide(p){
    p.x=THREE.MathUtils.clamp(p.x,-0.10,0.10)
    p.y=0
    p.z=0.007
    const value=min+(p.x+0.10)/0.2*(max-min)
    return{kind:slider.kind,value:slider.kind==='ph'?Math.round(value*10)/10:Math.round(value/25)*25}
   }})
  }
  return entries
 }
 const sliderRay=new THREE.Raycaster()
 function hitControl(ndc:THREE.Vector2){
  options.camera.updateMatrixWorld()
  sliderRay.setFromCamera(ndc,options.camera)
  for(const control of presentedControls().filter(c=>c.intent.kind==='handling'&&c.ownerId===view?.selectedEntity)){
   if(control.intent.kind!=='handling')continue
   const owner=objectFor(control.intent.entityId)
   if(!owner)continue
   owner.updateWorldMatrix(true,true)
   const caps:THREE.Object3D[]=[]
   owner.traverse(n=>{if(/_cap$|_hinged_lid$|_cloth_stop$/.test(n.name))caps.push(n)})
   if(sliderRay.intersectObjects(caps,true).some(h=>objectIsVisible(h.object)))return {...control,parent:owner,position:new THREE.Vector3(),width:0.03,height:0.03}
  }
  for(const slider of sliders.values()){
   const control=presentedControls().find(c=>c.id==='equivalent-'+slider.kind+'-1')
   if(!slider.base.visible||!control||control.enabled)continue
   slider.base.updateWorldMatrix(true,true)
   if(sliderRay.intersectObject(slider.base,true).length)return {...control,parent:slider.base,position:new THREE.Vector3(),width:0.22,height:0.025}
  }
  return null
 }
 const unregisterDiagnostics=registerInteractionDiagnostics(()=>{
  const rect=options.canvas?.getBoundingClientRect()
  function project(p:THREE.Vector3){
   options.camera.updateMatrixWorld()
   const ndc=p.clone().project(options.camera)
   return{
    x:rect?rect.left+(ndc.x+1)*rect.width/2:0,
    y:rect?rect.top+(1-ndc.y)*rect.height/2:0,
    visible:ndc.z>=-1&&ndc.z<=1&&Math.abs(ndc.x)<=1&&Math.abs(ndc.y)<=1
   }
  }
  const controls=presentedControls().map(c=>({id:c.id,label:c.label,enabled:c.enabled,ownerId:c.ownerId,point:null as null,rayHitId:null as null}))
  const targets=options.targets().filter(t=>objectIsVisible(t.object))
  const entities=targets.map(t=>{
   const body=t.entityId==='pipette'?t.object.getObjectByName('pipette_1')??t.object:t.object
   const b=renderedCameraBounds([body]),center=b.getCenter(new THREE.Vector3()),size=b.getSize(new THREE.Vector3())
   let point=project(center)
   search:for(const h of [0.55,0.72,0.88,0.35])for(const dx of [0,-0.22,0.22]){
    const p=new THREE.Vector3(center.x+size.x*dx,b.min.y+size.y*h,b.max.z+0.0001),q=project(p)
    const ndc=p.clone().project(options.camera)
    if(q.visible&&pickSceneEntity(options.camera,ndc,targets)===t.entityId){point=q;break search}
   }
   return{id:t.entityId,point,mouth:project(operationAnchor(t.object,t.entityId==='tip-box'?'tipDock':'mouth'))}
  })
  return{
   available:true,
   lastDrop,
   dragging:dragging?.getSnapshot(),
   selectedEntity:view?.selectedEntity,
   volumeUl:view?.volumeUl,
   contextKey:context,
   preparation:view?.preparation,
   controls,
   entities,
   pipette:pipetteFeedback.getSnapshot(),
   busy:pipetteFeedback.isBusy(),
   viewport:rect?{x:rect.x,y:rect.y,width:rect.width,height:rect.height}:null
  }
 })
 const motionAbort=new AbortController()
 options.canvas?.addEventListener('lab:camera-operation',event=>{if((event as CustomEvent<{kind:string}>).detail?.kind==='drag-start')pipetteFeedback.interrupt()},{signal:motionAbort.signal})
 const dragging=options.canvas&&options.orbit?createSceneDragging({
  canvas:options.canvas,
  camera:options.camera,
  orbit:options.orbit,
  getContextKey:()=>view?.contextKey??'',
  getBindings:bindings,
  getTargets:options.targets,
  canTouchDrag:id=>view?.selectedEntity===id,
  onControlRejected(message){
   options.canvas?.dispatchEvent(new CustomEvent('lab:presentation-rejected',{detail:{message},bubbles:true}))
  },
  getDropHints:dropHints,
  onDrop(id,target){
   const result=performDrop(id,target)
   lastDrop={id,target,...result}
   return result
  },
  onPreview(state){
   dragVisual.preview(state)
   const decision=state.active?dropDecision(state.sourceId,state.targetId):null
   options.canvas?.dispatchEvent(new CustomEvent('lab:drag-preview',{detail:{active:state.active,message:decision&&decision.kind!=='reject'?decision.message:'请移到本步发光落点；松开无效位置将返回。'},bubbles:true}))
  },
  reducedMotion:()=>view?.guidance?.reducedMotion??false,
  hitControl,
  select:options.select,
  emit
 }):null
 return{
  isBlocked:()=>dragging?.isBlocked()??false,
  cancel:()=>dragging?.cancel(),
  onIntent(listener:(intent:InSceneIntent)=>SceneOutcome){
   listeners.add(listener)
   return()=>{listeners.delete(listener)}
  },
  sync(next:InSceneView){
   if(disposed)return
   const changed=context!==next.contextKey
   if(changed){
    dragging?.cancel()
    handling.dispose()
    error.dispose()
    for(const f of flows.values())f.stop()
   }
   context=next.contextKey
   view=next
   pipetteFeedback.sync(context,!!next.tipAttached,next.pending,{resetKey:next.visualResetKey,tipVisualId:next.tipVisualId,pendingLiquid:next.pendingLiquid})
   samples.sync(next)
   const pumpRoot=objectFor('feed-system')
   if(pumpRoot&&next.pumpOperation){
    if(!flows.has(pumpRoot))flows.set(pumpRoot,createPumpFlow(pumpRoot))
    if(!changed&&lastPumpOperation!==next.pumpOperation.id)flows.get(pumpRoot)!.play(next.pumpOperation.pumpId)
    lastPumpOperation=next.pumpOperation.id
   }else lastPumpOperation=null
   for(const entity of ['reaction',...options.targets().filter(t=>t.entityId.startsWith('reagent:')).map(t=>t.entityId)]){
    const root=objectFor(entity)
    if(root)handling.sync(root,next.preparation?.openEntityIds.includes(entity)??false)
   }
   syncControls()
  },
  samples:()=>samples.targets(),
  sampleObject:(id:string)=>samples.get(id),
  sampleLiquid:samples.liquid,
  feedback(result:SceneOutcome){
   if(!result.accepted){
    const object=objectFor(result.targetId)
    if(object)error.flash(object)
   }
  },
  describe:presentedControls,
  describeDraggables:()=>bindings().map(b=>b.id),
  dropHints,
  performDrop,
  playReceipt:pipetteFeedback.play,
  isAnimating:()=>pipetteFeedback.isBusy()||samples.isBusy(),
  settleVisual(){
   pipetteFeedback.interrupt()
   samples.settle()
  },
  focusObjects(id:string){return [...(objectFor(id)?[objectFor(id)!]:[])]},
  activateControl(id:string,key:string):SceneOutcome{
   const control=presentedControls().find(c=>c.id===id)
   if(!control||!view||view.contextKey!==key)return{accepted:false,message:'实验或当前部件已变化，请重新选择本步操作。',targetId:'reaction',ruleIds:[]}
   if(!control.enabled)return{accepted:false,message:control.reason??'当前操作尚未开放，请先完成本步准备。',targetId:control.ownerId??'reaction',ruleIds:[]}
   return emit({...control.intent,contextKey:key})
  },
  update(delta:number){
   if(disposed)return
   error.update(delta)
   dragging?.update(delta)
   pipetteFeedback.update(delta)
   samples.update(delta)
   flows.forEach(f=>f.update(delta))
   handling.update(view?.guidance?.reducedMotion?10:delta)
  },
  dispose(){
   if(disposed)return
   disposed=true
   unregisterDiagnostics()
   handling.dispose()
   motionAbort.abort()
   pipetteFeedback.dispose()
   dragging?.dispose()
   dragVisual.dispose()
   samples.dispose()
   error.dispose()
   listeners.clear()
   for(const [node,r]of screens){
    if(node.material===r.screen.material)node.material=r.original
    r.screen.dispose()
   }
   screens.clear()
   for(const s of sliders.values()){
    s.base.removeFromParent()
    s.base.traverse(o=>{
     if(o instanceof THREE.Mesh){
      o.geometry.dispose()
      for(const m of Array.isArray(o.material)?o.material:[o.material])m.dispose()
     }
    })
   }
   sliders.clear()
   flows.forEach(f=>f.dispose())
   flows.clear()
  },
  resetVisualDrags(){
   dragging?.cancel()
   for(const t of options.targets())resetDragPosition(t.object)
  },
 }
}
