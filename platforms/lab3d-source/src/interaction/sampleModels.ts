import {registerLiquidDiagnostics,type LiquidBinding} from '../scene/liquidDiagnostics.ts'
import {createLiquidTween} from '../scene/liquidTween.ts'
import * as THREE from 'three'
import type { InSceneView } from './inSceneTypes.ts'
import {createVessel,disposeUnsharedTree,type RenderAssets,type VesselModel} from '../scene/renderAssets.ts'
import {createProfileLiquid} from '../scene/liquidMesh.ts'
import {resetDragPosition} from './interactionLayers.ts'
export function createSampleModels(options:{scene:THREE.Scene;assets:RenderAssets;objectFor(id:string):THREE.Object3D|null}){
 const root=new THREE.Group()
 root.name='actual_sample_models'
 options.scene.add(root)
 const records=new Map<string,{object:THREE.Group;liquid:ReturnType<typeof createProfileLiquid>;destination:THREE.Vector3;origin:THREE.Vector3;progress:number;model:VesselModel;tween:ReturnType<typeof createLiquidTween>;binding?:LiquidBinding;holder?:THREE.Object3D;unregister:()=>void}>()
 let context=''
 let disposed=false
 function remove(id:string){
  const r=records.get(id)
  if(!r)return
  r.unregister()
  r.tween.dispose()
  r.liquid.dispose()
  r.object.removeFromParent()
  disposeUnsharedTree(r.object)
  records.delete(id)
 }
 return{
  sync(view:InSceneView){
   if(disposed)return
   if(context!==view.contextKey){
    for(const id of [...records.keys()])remove(id)
    context=view.contextKey
   }
   root.visible=view.enabled
   for(const id of [...records.keys()])if(!view.samples.some(s=>s.id===id))remove(id)
   for(const [index,sample]of view.samples.entries()){
    let r=records.get(sample.id)
    if(!r){
     const model=createVessel(options.assets,{name:'actual_sample_'+sample.id,kind:'tube',radius:0.0075,height:0.045,label:{title:sample.label,subtitle:'按样品编号交接',footer:'体积与资格见记录'},closure:'hinged',appearance:'polypropylene',quality:'background',clarity:true})
     const liquid=createProfileLiquid({profile:model.profile,assets:options.assets,key:'actual-sample'})
     model.group.add(liquid.anchor)
     root.add(model.group)
     r={object:model.group,liquid,destination:new THREE.Vector3(),origin:new THREE.Vector3(),progress:1,model,tween:createLiquidTween(),unregister:()=>{}}
     records.set(sample.id,r)
     const entry=r
     entry.unregister=registerLiquidDiagnostics(model.group,()=>({binding:entry.binding,liquid:entry.liquid,model:entry.object,occluders:entry.holder?[entry.holder]:[]}))
     r.object.userData={...r.object.userData,entityId:'sample:'+sample.id,sampleId:sample.id,label:sample.label}
    }
    const rack=sample.location==='hplc'?'injection-tray':sample.status==='quenching'||sample.status==='quenched'?'quench':sample.status==='processing'?'prep-station':'sample-rack'
    const target=options.objectFor(rack)??options.objectFor('sample-rack')
    r.holder=target??undefined
    if(target){
     const p=target.localToWorld(new THREE.Vector3(-0.075+(index%3)*0.075,0.04+Math.floor(index/6)*0.06,index%6<3?-0.045:0.045))
     const destination=root.worldToLocal(p)
     const first=r.object.userData.status===undefined
     if(!r.destination.equals(destination)||first){
      r.destination.copy(destination)
      r.origin.copy(r.object.position)
      r.progress=first||view.guidance?.reducedMotion?1:0
      if(r.progress===1)r.object.position.copy(destination)
     }
    }
    r.binding=sample.binding
    r.model.setCapacity(sample.binding?.capacityUl??null)
    const first=r.object.userData.status===undefined
    r.object.userData.status=sample.status
    r.tween.setTarget(sample.fraction,first||!!view.guidance?.reducedMotion)
    const fill=r.tween.getSnapshot()
    r.liquid.setFraction(fill.known?fill.fraction:null)
    r.liquid.body.userData.targetFraction=fill.known?fill.target:null
   }
  },
  liquid(id:string){return records.get(id.replace(/^sample:/,''))?.liquid},
  get(id:string){return records.get(id.replace(/^sample:/,''))?.object??null},
  targets(){return [...records].map(([id,r])=>({entityId:'sample:'+id,object:r.object,label:String(r.object.userData.label)}))},
  isBusy:()=>[...records.values()].some(r=>r.progress<1||r.tween.getSnapshot().playing),
  settle(){
   for(const r of records.values()){
    r.progress=1
    r.object.position.copy(r.destination)
    const fill=r.tween.getSnapshot()
    r.tween.setTarget(fill.known?fill.target:null,true)
    r.liquid.setFraction(fill.known?fill.target:null)
    r.liquid.updatePlane()
   }
  },
  update(delta=0){
   for(const r of records.values()){
    r.tween.update(delta)
    const fill=r.tween.getSnapshot()
    r.liquid.setFraction(fill.known?fill.fraction:null)
    if(r.progress<1){
     r.progress=Math.min(1,r.progress+Math.min(Math.max(0,delta),0.1)/0.65)
     r.object.position.lerpVectors(r.origin,r.destination,THREE.MathUtils.smoothstep(r.progress,0,1))
     r.object.position.y+=Math.sin(r.progress*Math.PI)*0.035
    }
    r.liquid.updatePlane()
   }
  },
  resetPositions(){for(const r of records.values())resetDragPosition(r.object)},
  dispose(){
   if(disposed)return
   disposed=true
   for(const id of [...records.keys()])remove(id)
   root.removeFromParent()
  },
 }
}
