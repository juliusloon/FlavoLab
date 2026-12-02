import {chromium} from 'playwright';import fs from 'node:fs';import assert from 'node:assert/strict';
import {createRouteSession,currentStep} from '../src/student/session.ts';import {instruction,dispatchPhysical,tickPhysical} from '../src/student/direct.ts';
function fixture(route,stop){const s=createRouteSession(route);for(let i=0;i<1500;i++){const step=currentStep(s),w=instruction(s);if(stop(s,step,w))return JSON.stringify({active:route,sessions:{[route]:s}});if(w.kind==='adjust'){s.volumeText=String(step.expectedUl/(['P5','P10'].includes(step.tool)?1000:1));dispatchPhysical(s,{kind:'tap',source:w.source},1000)}else dispatchPhysical(s,{kind:w.kind,source:w.source,target:w.target},1000);tickPhysical(s,10000)}throw Error('fixture stalled')}

const browser=await chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
try{
 for(const [route,id]of [['R2','r2-heat60'],['R3','r3-medium-topup']]){
 const p=await browser.newPage({viewport:{width:1440,height:900}});const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(data=>localStorage.setItem('flavoglycolab.immersive.v4',data),fixture(route,(_,step)=>step.id===id));await p.goto('http://127.0.0.1:5176/',{waitUntil:'networkidle'});await p.waitForFunction(()=>window.studentLabDebug&&!window.studentLabDebug.getSceneDiagnostics().moving);
 const before=await p.evaluate(()=>window.studentLabDebug.getSnapshot());await p.locator('[data-panel-action="procedure"]').click();
 for(let i=0;i<300;i++){await p.waitForTimeout(120);const d=await p.evaluate(()=>({s:window.studentLabDebug.getSnapshot(),d:window.studentLabDebug.getSceneDiagnostics()}));if(d.s.stepIndex!==before.stepIndex&&!d.d.procedureRunning)break;const skip=p.locator('[data-playback="skip"]');if(await skip.isEnabled())await skip.click();if(i===299)throw Error('repeat stalled '+id)}
 const after=await p.evaluate(()=>window.studentLabDebug.getSnapshot());assert.equal(after.stepIndex,before.stepIndex+1);assert.equal(after.physical.busyUntil,0);
 if(route==='R3')assert.equal(after.physical.volumes.reaction-before.physical.volumes.reaction,5000);
 await p.waitForTimeout(1500);assert.equal((await p.evaluate(()=>window.studentLabDebug.getSnapshot())).physical.events.length,after.physical.events.length,'repeat advanced next step');assert.deepEqual(errors,[]);
 await p.screenshot({path:'handoff/evidence/refinement-v7/repeat-'+id+'.png'});await p.close();console.log('PASS optional repeat / skip current animation / stops at boundary',id);
 }
}finally{await browser.close()}
