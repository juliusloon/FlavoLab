import {chromium} from 'playwright';import fs from 'node:fs';import assert from 'node:assert/strict';
const browser=await chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
const out='handoff/evidence/refinement-v8';fs.mkdirSync(out,{recursive:true});
try{
 const p=await browser.newPage({viewport:{width:1440,height:900},recordVideo:{dir:out+'/video'}}),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(data=>localStorage.setItem('flavoglycolab.immersive.v4',data),fs.readFileSync('handoff/evidence/refinement-v5/R1-filter.json','utf8'));
 await p.goto('http://127.0.0.1:5176/',{waitUntil:'networkidle'});await p.waitForFunction(()=>window.studentLabDebug&&!window.studentLabDebug.getSceneDiagnostics().moving);
 const before=await p.evaluate(()=>window.studentLabDebug.getSceneDiagnostics()),pt=before.parts.find(x=>x.id==='filter:start');
 await p.screenshot({path:out+'/filter-before.jpg',type:'jpeg',quality:65});await p.mouse.move(pt.x,pt.y);await p.mouse.down();await p.waitForTimeout(380);await p.mouse.up();
 let previous=Infinity;for(let i=0;i<4;i++){await p.waitForTimeout(350);const d=await p.evaluate(()=>window.studentLabDebug.getSceneDiagnostics());assert.deepEqual(d.camera,before.camera,'filter camera moved during animation');assert.ok(d.filterAnimation.liquidScale<=previous+.001);previous=d.filterAnimation.liquidScale}
 await p.locator('[data-playback="skip"]').click();await p.waitForTimeout(200);
 assert.equal(await p.evaluate(()=>window.studentLabDebug.getSnapshot().physical.volumes.syringe),0);assert.equal(await p.evaluate(()=>window.studentLabDebug.getSnapshot().physical.volumes['vial:sample:R1-30min']),500);
 const events=await p.evaluate(()=>window.studentLabDebug.getSnapshot().physical.events.length);await p.waitForTimeout(1500);assert.equal(await p.evaluate(()=>window.studentLabDebug.getSnapshot().physical.events.length),events,'skip performed next operation');assert.equal(await p.evaluate(()=>window.studentLabDebug.getSnapshot().physical.busyUntil),0);assert.ok(await p.locator('[data-playback="skip"]').isVisible());assert.ok(await p.locator('[data-playback="skip"]').isDisabled());
 assert.deepEqual(errors,[]);console.log('PASS fixed camera / progressive filtration / skip conserves volume');await p.close();
}finally{await browser.close()}
