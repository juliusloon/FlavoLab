import fs from 'node:fs'
import {labRoutes} from '../src/student/routes.ts'
import {createRouteSession,currentStep} from '../src/student/session.ts'
import {physical,instruction,dispatchPhysical,tickPhysical} from '../src/student/direct.ts'
fs.mkdirSync('handoff/evidence/refinement-v3',{recursive:true})
for(const route of labRoutes){
 const s=createRouteSession(route.id);let n=0
 while(!s.complete&&n++<1000){
  const step=currentStep(s),w=instruction(s)
  if((step.id==='r1-sample'||step.id==='r3-sample12')&&w.source.endsWith('plunger')&&!s.aspirated||step.id==='r1-buffer'&&w.target==='waste'){
   const name=route.id+'-'+(w.target==='waste'?'eject':'aspirate')
   fs.writeFileSync('handoff/evidence/refinement-v3/'+name+'.json',JSON.stringify({active:route.id,sessions:{[route.id]:s}}))
  }
  if(w.kind==='adjust'){
   if(step.kind==='transfer')s.volumeText=String(step.expectedUl/(['P5','P10'].includes(step.tool)?1000:1))
   else if(step.kind==='mass')s.massText=String(step.expectedG)
   dispatchPhysical(s,{kind:'tap',source:w.source})
  }else dispatchPhysical(s,{kind:w.kind,source:w.source,target:w.target},1000)
  tickPhysical(s,10000)
 }
 if(!s.complete)throw Error(route.id+' stalled')
 fs.writeFileSync('handoff/evidence/refinement-v3/'+route.id+'-complete.json',JSON.stringify({active:route.id,sessions:{[route.id]:s}}))
}
