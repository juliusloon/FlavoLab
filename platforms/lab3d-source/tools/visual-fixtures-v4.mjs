import fs from 'node:fs'
import {labRoutes} from '../src/student/routes.ts'
import {createRouteSession,currentStep} from '../src/student/session.ts'
import {physical,instruction,dispatchPhysical,tickPhysical} from '../src/student/direct.ts'
import {checkpoint} from '../src/student/recovery.ts'
const out='handoff/evidence/refinement-v4';fs.mkdirSync(out,{recursive:true})
for(const route of labRoutes){
 const s=createRouteSession(route.id);let n=0;const seen=new Set()
 while(!s.complete&&n++<1200){
  checkpoint(s);const step=currentStep(s),w=instruction(s)
  let tag=w.source==='filter:start'?'filter':w.source.startsWith('syringe-fill:')?'syringe':w.source==='hplc:lid'?'autosampler':w.source==='add-substrate'?'feed':step.id==='r3-convert'&&w.source==='clock'?'conversion':null
  if((step.id==='r1-sample'||step.id==='r3-sample12')&&w.source.endsWith('plunger')&&!s.aspirated)tag='aspirate'
  if(tag&&!seen.has(tag)){seen.add(tag);fs.writeFileSync(out+'/'+route.id+'-'+tag+'.json',JSON.stringify({active:route.id,sessions:{[route.id]:s}}))}
  if(w.kind==='adjust'){s.volumeText=String(step.expectedUl/(['P5','P10'].includes(step.tool)?1000:1));dispatchPhysical(s,{kind:'tap',source:w.source})}
  else dispatchPhysical(s,{kind:w.kind,source:w.source,target:w.target},1000)
  tickPhysical(s,10000)
 }
 if(!s.complete)throw Error(route.id+' stalled '+JSON.stringify(instruction(s)))
 fs.writeFileSync(out+'/'+route.id+'-complete.json',JSON.stringify({active:route.id,sessions:{[route.id]:s}}))
}
