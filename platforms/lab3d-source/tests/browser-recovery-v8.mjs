import {chromium} from 'playwright'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const out='handoff/evidence/refinement-v8'
const browser=await chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
async function settle(p){await p.waitForFunction(()=>{const d=window.studentLabDebug?.getSceneDiagnostics();return d&&!d.moving&&!d.animating},null,{timeout:90000})}
const stable=async p=>p.evaluate(()=>{const d=window.studentLabDebug.getSceneDiagnostics();return {presentation:d.presentation.map(o=>({id:o.id,position:o.position.map(n=>+n.toFixed(6)),rotation:o.rotation.map(n=>typeof n==='number'?+n.toFixed(6):n)})),liquid:d.liquids.map(o=>[o.id,o.fraction]),motors:d.motors}})
try{
 for(const name of ['R1-filter','R3-feed','R3-conversion']){
  const p=await browser.newPage({viewport:{width:1440,height:900}});const errors=[];p.on('pageerror',e=>errors.push(e.message))
  await p.addInitScript(data=>localStorage.setItem('flavoglycolab.immersive.v4',data),fs.readFileSync('handoff/evidence/refinement-v4/'+name+'.json','utf8'));await p.goto('http://127.0.0.1:5176/',{waitUntil:'networkidle'});await settle(p)
  if(name==='R1-filter'){const pt=await p.evaluate(()=>window.studentLabDebug.getSceneDiagnostics().parts.find(o=>o.id==='filter:start'));await p.mouse.move(pt.x,pt.y);await p.mouse.down();await p.waitForTimeout(380);await p.mouse.up();assert.ok(await p.evaluate(()=>window.studentLabDebug.getSnapshot().physical.busyUntil))}
  else {await p.locator('[data-panel-action="'+(name==='R3-feed'?'add-substrate':'clock')+'"]').click();await p.waitForTimeout(250);assert.ok(await p.evaluate(()=>window.studentLabDebug.getSceneDiagnostics().animating))}
  await p.locator('[data-guide-details]').click();await p.locator('[data-recover="'+(name==='R1-filter'?'current':'previous')+'"]').click();await settle(p)
  assert.equal(await p.evaluate(()=>window.studentLabDebug.getSnapshot().physical.busyUntil),0)
  const before=await stable(p);assert.equal(before.motors.vortex,0)
  // Remove injection script before reload so saved recovery, not the original fixture, is restored.
  const saved=await p.evaluate(()=>localStorage.getItem('flavoglycolab.immersive.v4'))
  await p.screenshot({path:out+'/recovered-'+name+'.png'});assert.deepEqual(errors,[]);await p.close();
  const q=await browser.newPage({viewport:{width:1440,height:900}});await q.addInitScript(data=>localStorage.setItem('flavoglycolab.immersive.v4',data),saved);await q.goto('http://127.0.0.1:5176/',{waitUntil:'networkidle'});await settle(q)
  assert.deepEqual(await stable(q),before,'Recovered geometry differs from a fresh reconstruction')
  console.log('PASS animation cancel + physical reconstruction',name);await q.close()
 }
}finally{await browser.close()}
