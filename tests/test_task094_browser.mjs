import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
const base=process.env.FRONTEND_URL||'http://10.70.160.64:8769/'
const out=process.env.FGL_TEST_OUTPUT||'/tmp/flavo-task094-browser'
await fs.mkdir(out,{recursive:true})
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
const context=await browser.newContext({storageState:process.env.FGL_RESUME_STANDARD||undefined,viewport:{width:1440,height:1000},reducedMotion:'reduce'})
const page=await context.newPage();page.setDefaultTimeout(20000)
const errors=[];page.on('pageerror',e=>errors.push(e.message))
const milestones=[]
async function checkpoint(name){milestones.push(name);console.log('PASS',name);await fs.writeFile(out+'/progress.json',JSON.stringify({milestones,errors},null,2))}
const drive = async(frame)=>{
 await frame.evaluate(async()=>{
  const nap=n=>new Promise(r=>setTimeout(r,n))
  const visible=e=>e&&!e.disabled&&!e.hidden&&e.getClientRects().length>0
  const click=id=>{const b=document.querySelector('[data-panel-action="'+id+'"]');if(visible(b)){b.click();return true}return false}
  const set=(e,value)=>{if(!e)return;e.value=value;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))}
  let repeated='',stuck=0
  for(let i=0;i<5000;i++){
   const d=window.studentLabDebug,s=d.getSnapshot(),w=d.getInstruction(),step=d.getRoute().steps[s.stepIndex],scene=d.getSceneDiagnostics()
   if(s.messageKind==='error')throw Error('physical: '+s.message+' / '+w.source)
   const fingerprint=s.stepIndex+':'+s.actionIndex+':'+s.physical?.cursor+':'+w.source+':'+scene?.coursePlayback?.label
   if(fingerprint===repeated)stuck++;else stuck=0
   repeated=fingerprint
   if(stuck>220)throw Error('stuck '+fingerprint+' buttons '+[...document.querySelectorAll('#operation-panel button')].map(x=>x.dataset.panelAction+':'+x.textContent).join('|'))
   if(scene?.animating||scene?.moving||s.physical?.busyUntil||scene?.coursePlayback){
    document.querySelector('[data-playback=skip]')?.click();await nap(45);continue
   }
   const remaining=d.getCourse()?.groups.filter(g=>!g.session.complete).length||1
   if(click('complete-course')){if(remaining<=1)return;await nap(30);continue}
   let batch=false
   for(const id of ['prepare-common','course-prep','course-peers','prepare-course-samples','begin-course-analysis','procedure','batch'])if(click(id)){batch=true;break}
   if(batch){await nap(30);continue}
   if(w.kind==='adjust'&&step.kind==='transfer'){
    set(document.querySelector('[data-number-value]'),String(step.expectedUl/(['P5','P10'].includes(step.tool)?1000:1)));click('confirm-number')
   }else if(w.source==='a-prediction'){set(document.querySelector('[data-setting=prediction]'),'尚不能判断');click('a-prediction')
   }else if(w.source==='a-identity'){
    const plan=d.getCourse()?.groups.find(g=>g.key===d.getCourse().active)?.session.planId
    const map={'position-3':['3-O','487.0848'],'position-5':['5-O','465.1036'],'position-7':['7-O','465.1040']},answers=map[plan]||map['position-3']
    set(document.querySelector('[data-setting=position]'),answers[0]);set(document.querySelector('[data-setting=anomer]'),'β');set(document.querySelector('[data-setting=ion]'),answers[1]);click('a-identity')
   }else if(w.source==='sep-keep'){
    const plan=d.getCourse()?.groups.find(g=>g.key===d.getCourse().active)?.session.planId
    set(document.querySelector('[data-setting=phase]'),plan==='position-7'?'lower':'upper');click('sep-keep')
   }else if(w.kind==='panel'){
    if(!click(w.source)){const b=[...document.querySelectorAll('#operation-panel button')].find(b=>visible(b)&&b.textContent.trim()===w.text);if(b)b.click();else throw Error('missing panel '+w.source+' / '+w.text)}
   }else if(!click('apply-current'))throw Error('missing apply-current '+w.source+' / '+w.kind)
   await nap(15)
  }
  throw Error('driver action limit')
 }).catch(error=>{if(!frame.page().url().includes('view=results'))throw error})
}
try{
 if(!process.env.FGL_RESUME_STANDARD){
 await page.goto(base+'#/home',{waitUntil:'networkidle'})
 assert.equal(await page.locator('.home-course-routes article').count(),4)
 assert(await page.getByRole('heading',{name:/智能算法驱动的药物逆合成路线设计/}).isVisible())
 await page.screenshot({path:out+'/home.png',fullPage:true});await checkpoint('homepage preserved with four route entries and inverse-design placeholder')
 await page.getByRole('button',{name:'开始新实验',exact:true}).click();await page.getByRole('heading',{name:'选择本次实验任务',exact:true}).waitFor()
 assert.equal(await page.locator('.course-route-grid>article').count(),4)
 await checkpoint('home enters new journey without old three-paper gates')
 const standards=['r1-a','r1-b','r2','r2-extension','r3']
 for(const route of standards){
  await page.goto(base+'#/experiments?view=prepare&route='+route)
  await page.getByRole('button',{name:'进入 3D 实验台',exact:true}).waitFor()
  assert.equal(await page.getByText('为什么做这轮实验',{exact:true}).count(),0)
  await page.getByRole('button',{name:'进入 3D 实验台',exact:true}).click()
  const f=page.frameLocator('.course-bench iframe')
  await f.locator('canvas').waitFor({timeout:40000})
  let child=page.frames().find(f=>f.url().includes('protocol=3'))
  await child.waitForFunction(()=>window.studentLabDebug?.getCourse()?.plan,{},{timeout:25000})
  const snapshot=await child.evaluate(()=>({plan:window.studentLabDebug.getCourse().plan,route:window.studentLabDebug.getRoute().shortName}))
  assert.equal(snapshot.plan.routeId,route);assert.equal(await page.locator('iframe').count(),1)
  assert(!child.url().includes('design.html'))
  console.log('LOADED',route,snapshot.route)
  if(route==='r2'){
   const id=await child.evaluate(()=>{window.__continuityToken=String(Math.random());return window.__continuityToken})
   await child.locator('[data-panel-action=apply-current]').click()
   await page.waitForTimeout(250)
   assert.equal(await child.evaluate(()=>window.__continuityToken),id,'progress must not reload iframe')
   const run=snapshot.plan.runId
   await page.reload();await page.frameLocator('iframe').locator('canvas').waitFor()
   child=page.frames().find(f=>f.url().includes('protocol=3'))
   await child.waitForFunction(()=>window.studentLabDebug?.getCourse()?.plan,{},{timeout:25000})
   assert.equal(await child.evaluate(()=>window.studentLabDebug.getCourse().plan.runId),run)
   await checkpoint('R3 actual action progress and reload keep same run')
  }
  await page.screenshot({path:out+'/bench-'+route+'.png'})
  await drive(child)
  await page.waitForURL(u=>u.hash.includes('view=results'),{timeout:30000})
  await page.getByRole('heading',{name:'实验结果与分析',exact:true}).waitFor()
  const r=await page.evaluate(()=>{const run=new URLSearchParams(location.hash.split('?')[1]).get('run');return JSON.parse(localStorage.getItem('flavoglycolab.course.host.v1.'+run))})
  assert.equal(r.plan.routeId,route);assert.equal(r.result.samples.length,r.plan.groups.length)
  assert(r.result.samples.every(s=>s.readings.length))
  assert.equal(await page.locator('.course-table tbody tr').count(),r.plan.groups.length)
  await page.locator('.course-table .course-reading').first().click()
  await page.getByRole('button',{name:'保存本次判断',exact:true}).click()
  await checkpoint(route+' complete through real 3D actions, protocol, result persistence and analysis')
 }
 await context.storageState({path:out+'/standards-state.json'})
 }else await checkpoint('reuse isolated standard records from prior actual UI run')
 // Cross-route tasks can use exactly the two relevant completed standards.
 for(const index of [0,1]){
  await page.goto(base+'#/experiments')
  await page.getByRole('button',{name:'开始这项比较',exact:true}).nth(index).click()
  for(let i=0;i<2;i++)await page.getByRole('button',{name:'采用已完成的标准实验',exact:true}).first().click()
  await page.getByRole('heading',{name:'根据证据推荐制备方案',exact:true}).waitFor()
  const ev=page.locator('.course-evidence-list .course-reading').first();await ev.click()
  await page.getByRole('textbox',{name:'路线比较结论',exact:true}).fill('结合本次结构、操作和检测证据推荐；不同文献口径分开解释。')
  await page.getByRole('button',{name:'保存路线比较',exact:true}).click()
  const pair=await page.evaluate(()=>{const id=new URLSearchParams(location.hash.split('?')[1]).get('case');return JSON.parse(localStorage.getItem('flavoglycolab.journey.v2')).tasks.find(t=>t.id===id)})
  assert.equal(pair.runIds.length,2);assert.equal(pair.notes.evidence.length,1);assert(pair.notes.conclusion)
  await page.screenshot({path:out+'/comparison-'+index+'.png',fullPage:true});await checkpoint('comparison '+index+' two relevant routes, evidence and conclusion')
 }
 // Enzyme inquiry starts before changed reagent; all selected groups load.
 await page.goto(base+'#/experiments?view=prepare&route=r2&task=r2-dose')
 await page.getByRole('button',{name:'进入 3D 实验台',exact:true}).click()
 await page.frameLocator('iframe').locator('canvas').waitFor()
 const child=page.frames().find(f=>f.url().includes('protocol=3'))
 await child.waitForFunction(()=>window.studentLabDebug?.getCourse()?.plan,{},{timeout:25000})
 let course=await child.evaluate(()=>window.studentLabDebug.getCourse())
 assert.equal(course.plan.groups.length,3);assert.equal(course.plan.representativeSampleId,'B02');assert(course.commonPreparationPending)
 await page.screenshot({path:out+'/inquiry-r3-selected.png'})
 const initial=await child.evaluate(()=>window.studentLabDebug.getSceneDiagnostics().comparisonSamples)
 assert.equal(initial.filter(s=>s.role==='reaction').length,3)
 await child.locator('[data-panel-action=prepare-common]').click()
 await child.waitForFunction(()=>!window.studentLabDebug.getCourse().commonPreparationPending,{},{timeout:20000})
 assert.equal(await child.evaluate(()=>window.studentLabDebug.getRoute().steps[window.studentLabDebug.getSnapshot().stepIndex].id),'r1-sus')
 await drive(child);await page.waitForURL(u=>u.hash.includes('view=results'),{timeout:30000})
 assert.equal(await page.locator('.course-table tbody tr').count(),3)
 assert(await page.getByText(/酶用量增加 100%/).isVisible())
 await checkpoint('R3 inquiry common additions, 3 samples, 1 manual group, differential entry and result tradeoff')

 for(const [routeId,taskId,count] of [['r1-a','r1-a-compare',2],['r1-b','r1-b-acids',3],['r2-extension','r2-extension-feed',3]]){
  await page.goto(base+'#/experiments?view=prepare&route='+routeId+'&task='+taskId)
  await page.getByRole('button',{name:'进入 3D 实验台',exact:true}).click()
  await page.frameLocator('iframe').locator('canvas').waitFor()
  const child=page.frames().find(f=>f.url().includes('protocol=3'))
  await child.waitForFunction(()=>window.studentLabDebug?.getCourse()?.plan,{},{timeout:25000})
  assert.equal(await child.evaluate(()=>window.studentLabDebug.getCourse().plan.groups.length),count)
  await drive(child)
  await page.waitForURL(u=>u.hash.includes('view=results'),{timeout:30000})
  assert.equal(await page.locator('.course-table tbody tr').count(),count)
  await checkpoint(taskId+' selected samples, actual preparation and complete result')
 }
 // Reuse R4 standard time series: no extra reaction.
 const before=await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('flavoglycolab.course.host.v1.')).length)
 await page.goto(base+'#/experiments?view=prepare&route=r3&task=r3-time')
 await page.getByRole('button',{name:'分析已有时间序列',exact:true}).click()
 await page.getByRole('heading',{name:'实验结果与分析',exact:true}).waitFor()
 const after=await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('flavoglycolab.course.host.v1.')).length)
 assert.equal(before,after);assert.equal(await page.locator('iframe').count(),0)
 await checkpoint('R4 time inquiry reuses existing samples without a new run')
 // Narrow layout, navigation back to home and source figures.
 await page.setViewportSize({width:390,height:844})
 await page.goto(base+'#/experiments')
 assert(await page.locator('.course-route-grid').isVisible())
 const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2)
 assert.equal(overflow,false)
 await page.screenshot({path:out+'/mobile.png',fullPage:true})
 await page.getByRole('link',{name:'首页',exact:true}).click();await page.locator('.home-page').waitFor()
 await checkpoint('mobile layout and return to preserved home')
 assert.deepEqual(errors,[])
 await fs.writeFile(out+'/report.json',JSON.stringify({milestones,errors},null,2))
 console.log('ALL PASS',milestones.length)
} catch(error){
 console.error(error.stack);try{await page.screenshot({path:out+'/failure.png',fullPage:true});await fs.writeFile(out+'/failure.json',JSON.stringify({url:page.url(),errors,frameState:await page.frames().at(-1).evaluate(()=>({course:window.studentLabDebug?.getCourse(),instruction:window.studentLabDebug?.getInstruction(),body:document.body.innerText})).catch(()=>null),body:(await page.locator('body').innerText()).slice(-5000)},null,2))}catch{}
 process.exitCode=1
} finally{await browser.close()}
