import {chromium} from 'playwright';import fs from 'node:fs';import assert from 'node:assert/strict';
const browser=await chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
const out='handoff/evidence/refinement-v6';fs.mkdirSync(out,{recursive:true});
try{
 const p=await browser.newPage({viewport:{width:1440,height:900},recordVideo:{dir:out+'/video'}}),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(data=>localStorage.setItem('flavoglycolab.immersive.v4',data),fs.readFileSync('handoff/evidence/refinement-v5/R1-filter.json','utf8'));
 await p.goto('http://127.0.0.1:5176/',{waitUntil:'networkidle'});await p.waitForFunction(()=>window.studentLabDebug&&!window.studentLabDebug.getSceneDiagnostics().moving);
 const before=await p.evaluate(()=>window.studentLabDebug.getSceneDiagnostics()),pt=before.parts.find(x=>x.id==='filter:start');
 await p.screenshot({path:out+'/filter-before.jpg',type:'jpeg',quality:65});await p.mouse.move(pt.x,pt.y);await p.mouse.down();await p.waitForTimeout(380);await p.mouse.up();
 let previous=Infinity;for(let i=0;i<4;i++){await p.waitForTimeout(350);const d=await p.evaluate(()=>window.studentLabDebug.getSceneDiagnostics());assert.deepEqual(d.camera,before.camera,'filter camera moved during animation');assert.ok(d.filterAnimation.liquidScale<=previous+.001);previous=d.filterAnimation.liquidScale}
 await p.locator('[data-playback="skip"]').click();await p.waitForTimeout(200);
 assert.equal(await p.evaluate(()=>window.studentLabDebug.getSnapshot().physical.volumes.syringe),0);assert.equal(await p.evaluate(()=>window.studentLabDebug.getSnapshot().physical.volumes['vial:sample:R1-30min']),500);
 assert.deepEqual(errors,[]);console.log('PASS fixed camera / progressive filtration / skip conserves volume');await p.close();
 const q=await browser.newPage({viewport:{width:1440,height:900},recordVideo:{dir:out+'/video'}});await q.addInitScript(data=>localStorage.setItem('flavoglycolab.immersive.v4',data),fs.readFileSync('handoff/evidence/refinement-v6/R2-heat-start.json','utf8'));await q.goto('http://127.0.0.1:5176/',{waitUntil:'networkidle'});await q.waitForFunction(()=>window.studentLabDebug&&!window.studentLabDebug.getSceneDiagnostics().moving);const index=await q.evaluate(()=>window.studentLabDebug.getSnapshot().stepIndex);await q.locator('[data-panel-action="procedure"]').click();
 for(let i=0;i<250;i++){await q.waitForTimeout(180);const state=await q.evaluate(()=>({s:window.studentLabDebug.getSnapshot(),d:window.studentLabDebug.getSceneDiagnostics()}));if(state.s.stepIndex!==index&&!state.d.procedureRunning)break;if(await q.locator('#playback-controls').isVisible())await q.locator('[data-playback="skip"]').click();if(i===249)throw Error('procedure stalled')}
 assert.ok(await q.evaluate(i=>window.studentLabDebug.getSnapshot().stepIndex>i,index));console.log('PASS one-click heat procedure / stops at current step boundary');await q.screenshot({path:out+'/heat-complete.jpg',type:'jpeg',quality:65});await q.close();
}finally{await browser.close()}
