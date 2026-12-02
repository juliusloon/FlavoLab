import {execFileSync} from 'node:child_process'
import {stripTypeScriptTypes} from 'node:module'
import {posix} from 'node:path'
import {pathToFileURL} from 'node:url'
import * as T from 'three'
import {createLabModels} from '../src/scene/labModels.ts'
import {modelStats} from '../src/scene/modelStats.ts'
import {fitOperationCamera} from '../src/scene/operationFraming.ts'
import {fitStationCamera} from '../src/scene/stationCamera.ts'
import {frontalStepDirection} from '../src/scene/orbitPolicy.ts'
const revision=process.argv[2]??'14bfc5f',cache=new Map()
function versioned(file){
 if(cache.has(file))return cache.get(file)
 const source=execFileSync('git',['show',revision+':'+file],{encoding:'utf8'})
 let code=stripTypeScriptTypes(source,{mode:'strip'})
 code=code.replace(/from\s*(['"])([^'"]+)\1/g,(_,quote,spec)=>{
  if(!spec.startsWith('.'))return 'from '+JSON.stringify(import.meta.resolve(spec))
  const resolved=posix.normalize(posix.join(posix.dirname(file),spec))
  return 'from '+JSON.stringify(resolved.startsWith('src/scene/')?versioned(resolved):pathToFileURL(process.cwd()+'/'+resolved).href)
 })
 const url='data:text/javascript;base64,'+Buffer.from(code).toString('base64');cache.set(file,url);return url
}
const {createLabModels:oldFactory}=await import(versioned('src/scene/labModels.ts'))
const oldScene=new T.Scene(),scene=new T.Scene(),old=oldFactory(oldScene),current=createLabModels(scene)
const select=m=>({
 pipette:m.assemblies.common.pipette,tipBox:m.assemblies.common.tips,sampleRack:m.assemblies.common.sampleRack,
 reactionTube:m.assemblies.r1.tube.group,mixer:m.assemblies.r1.mixer.root,waterBath:m.assemblies.r2.waterBath,
 shaker:m.assemblies.shake.shaker.root,fermenter:m.assemblies.fermenter.root,HPLC:m.assemblies.analysis.hplc,
})
const equipment=Object.entries(select(current)).map(([name,object])=>({name,before:modelStats(select(old)[name]),after:modelStats(object)}))
const framing=[]
for(const mode of ['R1_standard','R2_hydrolysis','R3_shake_flask','R3_fermenter']){
 old.layout.applyMode(mode);current.layout.applyMode(mode)
 for(const aspect of [1.6,.8]){
  const ids=['reaction',mode==='R3_fermenter'?'equipment':'pipette',...(mode==='R3_fermenter'?[]:['tip-box'])]
  const measure=(m,modern)=>{
   const camera=new T.PerspectiveCamera(45,aspect,.025,100),objects=ids.map(id=>m.layout.object(mode,id))
   let fit
   if(modern)fit=fitOperationCamera(camera,objects,frontalStepDirection())
   else{
    fit=fitStationCamera(camera,objects,frontalStepDirection(),aspect<.8?1.12:1.28)
    const d=Math.max(fit.distance,.18,fit.box.getSize(new T.Vector3()).length()*1.6)
    camera.position.copy(fit.target).addScaledVector(frontalStepDirection().normalize(),d);camera.lookAt(fit.target);camera.updateMatrixWorld()
   }
   let lo=new T.Vector2(Infinity,Infinity),hi=new T.Vector2(-Infinity,-Infinity)
   for(const x of [fit.box.min.x,fit.box.max.x])for(const y of [fit.box.min.y,fit.box.max.y])for(const z of [fit.box.min.z,fit.box.max.z]){const p=new T.Vector3(x,y,z).project(camera);lo.min(p);hi.max(p)}
   return{width:(hi.x-lo.x)/2,height:(hi.y-lo.y)/2,distance:camera.position.distanceTo(fit.target)}
  }
  framing.push({mode,aspect,before:measure(old,false),after:measure(current,true)})
 }
}
console.log(JSON.stringify({revision,total:{before:modelStats(oldScene),after:modelStats(scene)},equipment,framing},null,2))
old.dispose();current.dispose()
