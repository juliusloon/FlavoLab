import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const browser=await chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
try{
 for(const width of [1440,768,390]){
  const p=await browser.newPage({viewport:{width,height:900}}),errors=[];p.on('pageerror',e=>errors.push(e.message))
  await p.goto('http://127.0.0.1:5175/',{waitUntil:'networkidle'})
  await p.waitForFunction(()=>!!window.studentLabDebug?.getSceneDiagnostics())
  for(const route of ['R2','R3','R1']){await p.locator('[data-route="'+route+'"]').click();await p.waitForFunction(()=>!window.studentLabDebug.getSceneDiagnostics().moving);assert.equal(await p.evaluate(()=>window.studentLabDebug.getRoute().id),route)}
  assert.ok(await p.locator('[data-restart]').isVisible());
  p.once('dialog',d=>d.accept());await p.locator('[data-restart]').click();
  await p.waitForFunction(()=>{const d=window.studentLabDebug.getSceneDiagnostics();return !d.moving&&!d.animating});
  const initial=await p.evaluate(()=>window.studentLabDebug.getSnapshot());assert.equal(initial.stepIndex,0);assert.equal(initial.physical.events.length,1);
  const skip=p.locator('[data-playback="skip"]');assert.ok(await skip.isVisible());await p.waitForFunction(()=>document.querySelector('[data-playback="skip"]').disabled,null,{timeout:1000});assert.ok(await skip.isDisabled());
  const box=await skip.boundingBox();assert.ok(box.x>=0&&box.x+box.width<=width&&box.y>=0&&box.y+box.height<=900,'skip outside viewport');
  assert.equal(await p.locator('[data-panel-action="procedure"]').count(),0);
  await p.waitForTimeout(900);assert.equal((await p.evaluate(()=>window.studentLabDebug.getSnapshot())).physical.events.length,1);
  assert.equal(await p.locator('#zones button').count(),3);assert.equal(await p.locator('#guide [data-recover]').count(),2)
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  if(width===1440){for(const zone of ['prep','reaction','analysis']){await p.locator('[data-zone="'+zone+'"]').click();await p.waitForFunction(()=>!window.studentLabDebug.getSceneDiagnostics().moving)}}
  await p.screenshot({path:'handoff/evidence/refinement-v8/published-'+width+'.png'});assert.deepEqual(errors,[]);console.log('PASS published routes/zones/layout',width);await p.close()
 }
}finally{await browser.close()}
