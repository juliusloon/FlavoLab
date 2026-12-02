import {chromium} from 'playwright';import fs from 'node:fs';import assert from 'node:assert/strict';
const browser=await chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
try{for(const name of ['R1-stock','R1-sampler']){
 const p=await browser.newPage({viewport:{width:1440,height:900}});await p.emulateMedia({reducedMotion:'reduce'});const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.addInitScript(data=>localStorage.setItem('flavoglycolab.immersive.v4',data),fs.readFileSync('handoff/evidence/refinement-v5/'+name+'.json','utf8'));await p.goto('http://127.0.0.1:5176/',{waitUntil:'networkidle'});await p.waitForFunction(()=>window.studentLabDebug&&!window.studentLabDebug.getSceneDiagnostics().moving);
 const before=await p.evaluate(()=>window.studentLabDebug.getSnapshot());await p.locator('[data-panel-action="procedure"]').click();await p.waitForFunction(()=>!window.studentLabDebug.getSceneDiagnostics().procedureRunning,null,{timeout:90000});await p.waitForFunction(()=>!window.studentLabDebug.getSceneDiagnostics().animating);
 const after=await p.evaluate(()=>window.studentLabDebug.getSnapshot());if(name==='R1-stock'){assert.equal(after.stepIndex,before.stepIndex+1);assert.equal(after.physical.volumes.reaction,10)}else{assert.equal(after.stepIndex,before.stepIndex);assert.equal(after.hplcStage,'run')}
 assert.deepEqual(errors,[]);console.log('PASS shortcut / step boundary / physical state',name);await p.close()
}}finally{await browser.close()}
