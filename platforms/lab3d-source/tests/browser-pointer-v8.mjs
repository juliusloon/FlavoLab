import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const browser=await chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
const page=await browser.newPage({viewport:{width:1440,height:900}})
if(process.env.FAST)await page.emulateMedia({reducedMotion:'reduce'})
const errors=[];page.on('pageerror',e=>errors.push(e.message))
if(process.env.RESUME){const text=fs.readFileSync(process.env.RESUME_FILE||'/tmp/lab-immersive-failed-state.json','utf8');await page.addInitScript(data=>localStorage.setItem('flavoglycolab.immersive.v4',data),text)}
await page.goto(process.env.LAB_URL||'http://127.0.0.1:5174/',{waitUntil:'networkidle'})
const state=async()=>{await page.waitForFunction(()=>window.studentLabDebug?.getSnapshot);return page.evaluate(()=>({s:window.studentLabDebug.getSnapshot(),w:window.studentLabDebug.getInstruction(),d:window.studentLabDebug.getSceneDiagnostics(),r:window.studentLabDebug.getRoute()}))}
async function settle(){await page.waitForFunction(()=>{const d=window.studentLabDebug.getSceneDiagnostics();return !d.moving&&!d.animating&&!d.batching},null,{timeout:180000});await page.waitForTimeout(80)}
async function point(id){let v=await state();let p=v.d.parts.find(x=>x.id===id);assert.ok(p?.visible,'Not visible '+id);return p}
async function click(id,hold=false){const p=await point(id);await page.mouse.move(p.x,p.y);await page.mouse.down();if(hold)await page.waitForTimeout(380);await page.mouse.up()}
async function act() {
 if(await page.locator('#record-book').isVisible())await page.keyboard.press('Escape')
 await settle()
 let v=await state()
 if(v.s.physical?.busyUntil){await page.waitForTimeout(2700);return}
 await page.waitForTimeout(180);v=await state()
 if(!['panel','adjust'].includes(v.w.kind)&&v.w.source!=='notebook'){
  const ids=[v.w.source,...(v.w.target?[v.w.target]:[])]
  for(const id of ids){
   const point=id===v.w.target&&v.d.dropTarget?v.d.dropTarget:v.d.parts.find(x=>x.id===id)
   assert.ok(point?.visible,'next target is offscreen '+id)
   assert.ok(await page.evaluate(pt=>document.elementFromPoint(pt.x,pt.y)?.id==='lab-canvas',point),'HUD covers '+id)
  }
  assert.ok(v.d.contactVisibility.find(x=>x.id===v.w.source)?.clear,'model blocks source '+v.w.source)
 }
 if(await page.locator('[data-panel-action="batch"]').isVisible()){await page.locator('[data-panel-action="batch"]').click();await page.waitForTimeout(120);assert.ok((await state()).d.batching);await settle();return}
 const w=v.w,step=v.r.steps[v.s.stepIndex]
 console.log(v.r.id,v.s.stepIndex,w.kind,w.source,w.target??'')
 if(w.kind==='panel'){await page.locator('[data-panel-action="'+w.source+'"]').click();return}
 if(w.kind==='adjust'){
  const value=step.kind==='transfer'?step.expectedUl/(['P5','P10'].includes(v.s.selectedTool)?1000:1):step.expectedG
  if(await page.locator('[data-number-value]').isVisible()){await page.locator('[data-number-value]').fill(String(value));await page.locator('[data-panel-action="confirm-number"]').click();return}
  let expected,current,scale
  if(step.kind==='transfer'){expected=step.expectedUl;current=Number(v.s.volumeText||0)*(['P5','P10'].includes(v.s.selectedTool)?1000:1);scale=v.s.selectedTool==='P20'?1:v.s.selectedTool==='P200'?10:100}
  else if(w.source==='spatula'){expected=.4;current=Number(v.s.massText||0);scale=.01}
  else{const f=step.fields?.[v.s.physical.fieldIndex];expected=f?.expected??({'quench:temperature':100,'quench:duration':30,'centrifuge:rcf':12000,'centrifuge:duration':5}[w.source]);current=v.s.physical.fields[f?.key??w.source]??0;scale=w.source.includes('rcf')?1000:['ph','flow'].includes(f?.key)?.1:f?.key==='wavelength'?10:1}
  let count=Math.trunc((expected-current)/scale)
  const p=await point(w.source);await page.mouse.move(p.x,p.y)
  if(count){await page.mouse.down();await page.mouse.move(p.x+count*3+Math.sign(count)*.1,p.y);await page.mouse.up()}
  const residual=Math.round((expected-current-count*scale)/(scale*.1))
  if(residual){await page.keyboard.down('Shift');for(let n=0;n<Math.abs(residual);n++)await page.mouse.wheel(0,residual>0?-10:10);await page.keyboard.up('Shift')}
  await click(w.source)
 }else if(w.kind==='drop'){
  const a=await point(w.source),b=v.d.dropTarget?.id===w.target?v.d.dropTarget:await point(w.target),snapOffset=0
  const before=(await state()).d.camera
  await page.mouse.move(a.x,a.y);if(v.r.id==='R3'&&step.id==='r3-place'){await page.waitForTimeout(80);console.log('R3 SOURCE HOVER',await page.locator('#object-hint').textContent())}await page.mouse.down();await page.mouse.move(b.x+snapOffset,b.y,{steps:5});await page.mouse.up()
  if(!process.env.FAST&&(w.target==='tipbox'||w.target==='waste')){await page.waitForTimeout(120);const d=(await state()).d;assert.ok(d.animating);assert.ok((await page.locator('#object-hint').textContent()).length>0)}
  await settle()
  if(v.r.id==='R3'&&w.target==='reaction'){const d=(await state()).d;assert.ok(!d.toolRoofCollision&&!d.toolDoorCollision,'tool intersects shaker roof or door')}
  // Camera must not follow drag displacement; focus flight may start only after the operation.
  if((await state()).w.source===w.source&&(await state()).w.target===w.target)assert.ok((await state()).d.camera.every((v,i)=>Math.abs(v-before[i])<1e-8))
 }else if(w.source==='notebook')await page.locator('[data-record]').click()
 else {
  if(v.r.id==='R3'&&step.id==='r3-culture'){const p=await point(w.source);await page.mouse.move(p.x,p.y);await page.waitForTimeout(80);console.log('R3 START HOVER',await page.locator('#object-hint').textContent())}
  await click(w.source,w.kind==='hold')
 }
}
try{
 assert.equal(await page.locator('#guide [data-recover]').count(),2)
 assert.equal(await page.locator('#lab-panels [data-route]').count(),3)
 assert.equal(await page.evaluate(()=>window.studentLabDebug.getSceneDiagnostics().snapRadius),24)
 for(const routeId of (process.env.ROUTES||'R1,R2,R3').split(',')){
  if((await state()).r.id!==routeId){await page.keyboard.press('0');await settle();await page.locator('[data-route="'+routeId+'"]').click();await settle()}
  let last='',stagnant=0
  for(let i=0;i<500;i++){
    const v=await state();if(v.s.complete){
      console.log('COMPLETE',routeId,v.s.physical.events.length)
      await page.locator('[data-book-tab="results"]').click();assert.ok(await page.locator('.result-card').count()>=v.r.hplc.results.length)
      await page.locator('[data-book-tab="evidence"]').click();assert.ok(await page.locator('.evidence-card').count()>=3)
      for(const img of await page.locator('.evidence-card img').all())await img.evaluate(el=>el.decode())
      await page.locator('[data-book-tab="reflection"]').click();assert.ok((await page.locator('#record-book').textContent()).includes('反思'))
      await page.keyboard.press('Escape');break
    }
    const sig=JSON.stringify([v.s.stepIndex,v.w,v.s.volumeText,v.s.physical.cursor,v.s.physical.fieldIndex,v.s.physical.fields])
    stagnant=sig===last?stagnant+1:0;last=sig
    if(stagnant>2)throw Error('Stalled: '+v.s.message+' '+JSON.stringify(v.w))
    await act()
    if(i===499)throw Error('Guard exceeded')
  }
 }
 assert.deepEqual(errors,[])
 console.log('PASS V8 POINTER ROUTES / NO MANUAL CAMERA RESCUE / TARGET OCCLUSION')
}catch(e){console.error('FAIL',e.message);const saved=await page.evaluate(()=>localStorage.getItem('flavoglycolab.immersive.v4'));fs.writeFileSync('/tmp/lab-state-'+(process.env.ROUTES||'all')+'.json',saved||'{}');const v=await state();console.log(JSON.stringify({s:{route:v.s.routeId,step:v.s.stepIndex,message:v.s.message},w:v.w,d:{camera:v.d.camera,lastIntent:v.d.lastIntent,hitStack:v.d.hitStack,parts:v.d.parts.filter(x=>x.visible)}}));await page.screenshot({path:'/tmp/lab-immersive-failure.png'});process.exitCode=1}
await browser.close()
