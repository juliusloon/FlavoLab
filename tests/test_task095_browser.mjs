import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
const base=process.env.FRONTEND_URL||'http://10.70.160.64:8769/'
const out=process.env.FGL_TEST_OUTPUT||'/tmp/flavo-task095-browser'
await fs.mkdir(out,{recursive:true})
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
const context=await browser.newContext({viewport:{width:1440,height:1000},reducedMotion:'reduce'})
const page=await context.newPage();page.setDefaultTimeout(25000)
const errors=[];page.on('pageerror',e=>errors.push(e.message))
const milestones=[],diagnostics=[]
async function checkpoint(name){milestones.push(name);console.log('PASS',name);await fs.writeFile(out+'/progress.json',JSON.stringify({milestones,errors,diagnostics},null,2))}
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
    const map={'scheme-2002':['3-O','465'],'position-3':['3-O','487.0848'],'position-5':['5-O','465.1036'],'position-7':['7-O','465.1040']},answers=map[plan]||map['position-3']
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
 await page.goto(base+'#/home',{waitUntil:'networkidle'})
 await page.getByRole('button',{name:'开始学习',exact:true}).waitFor()
 assert.equal(await page.locator('.home-course-routes').count(),0)
 assert.equal(await page.locator('.home-challenge').count(),0)
 assert(await page.locator('#molecule-viewer canvas').count())
 await page.screenshot({path:out+'/home.png',fullPage:true})
 await page.getByRole('button',{name:'开始学习',exact:true}).click()
 await page.getByRole('button',{name:'了解合成难点',exact:true}).click()
 await page.getByRole('button',{name:'看看实验计划',exact:true}).click()
 await page.getByRole('heading',{name:'从一个目标，认识不同制备方法',exact:true}).waitFor()
 assert.equal(await page.locator('.map-route').count(),4)
 assert.equal(await page.getByText('从三篇研究出发，完成三次虚拟实验',{exact:true}).count(),0)
 await page.screenshot({path:out+'/intro.png',fullPage:true})
 await page.getByRole('link',{name:'选择本次实验任务',exact:true}).click()
 await page.getByRole('heading',{name:'选择本次实验任务',exact:true}).waitFor()
 assert.equal(await page.getByRole('button',{name:'开始这项比较',exact:true}).count(),2)
 assert.equal(await page.locator('.map-route').count(),4)
 assert(await page.getByText('枯草芽孢杆菌 · 胞内催化与供糖',{exact:true}).isVisible())
 await page.screenshot({path:out+'/tasks.png',fullPage:true})
 await checkpoint('compact home, original molecule, three-act introduction and four-plus-one route map')

 for(const route of ['r1-a','r1-b','r2','r2-extension','r3']){
  await page.goto(base+'#/experiments?view=prepare&route='+route)
  await page.getByRole('button',{name:'进入 3D 实验台',exact:true}).click()
  await page.frameLocator('iframe').locator('canvas').waitFor({timeout:40000})
  const child=page.frames().find(f=>f.url().includes('protocol=3'))
  await child.waitForFunction(()=>window.studentLabDebug?.getCourse()?.plan,{},{timeout:25000})
  const plan=await child.evaluate(()=>window.studentLabDebug.getCourse().plan)
  assert.equal(plan.routeId,route)
  assert.equal(plan.catalogVersion,'course-4')
  const rect=await page.locator('.course-bench').boundingBox(),iframeRect=await page.locator('.course-bench iframe').boundingBox()
  assert.equal(rect.x,0);assert.equal(rect.y,0);assert.equal(rect.width,1440);assert.equal(rect.height,1000)
  assert(iframeRect.height>=930,'scene should fill space below one compact header')
  const token=await child.evaluate(()=>window.__continuityToken=Math.random())
  await page.getByRole('button',{name:'实验原理',exact:true}).click()
  assert(await page.locator('.bench-principle .principle-reaction').isVisible())
  await page.getByRole('button',{name:'关闭实验原理',exact:true}).click()
  assert.equal(await child.evaluate(()=>window.__continuityToken),token,'principle must not recreate the experiment')
  if(route==='r1-a'){
   assert.equal(plan.groups[0].conditionId,'scheme-2002')
   await page.waitForTimeout(800)
   const d=await child.evaluate(()=>window.studentLabDebug.getSceneDiagnostics())
   assert(d.chemical.heatingVisible)
   await page.screenshot({path:out+'/r1-heating.png'})
  }
  await page.screenshot({path:out+'/bench-'+route+'.png'})
  diagnostics.push({route,initial:await child.evaluate(()=>window.studentLabDebug.getSceneDiagnostics())})
  await drive(child)
  await page.waitForURL(u=>u.hash.includes('view=results'),{timeout:30000})
  await page.getByRole('heading',{name:'实验结果与分析',exact:true}).waitFor()
  const record=await page.evaluate(()=>{const run=new URLSearchParams(location.hash.split('?')[1]).get('run');return JSON.parse(localStorage.getItem('flavoglycolab.course.host.v1.'+run))})
  assert.equal(record.plan.routeId,route)
  assert.equal(record.result.samples.length,record.plan.groups.length)
  assert(record.result.samples.every(s=>s.readings.length))
  if(route==='r1-a'){
   assert.equal(record.result.samples[0].readings.find(r=>r.metric==='mass').value,465)
   assert(record.result.samples[0].readings.every(r=>!r.source.includes('2011')))
   assert(!record.result.samples[0].readings.some(r=>r.value===39||r.value===56))
  }
  await page.locator('.course-table .course-reading').first().click()
  await page.getByRole('button',{name:'保存本次判断',exact:true}).click()
  await page.screenshot({path:out+'/results-'+route+'.png',fullPage:true})
  await checkpoint(route+' actual 3D steps, viewport, principle continuity and saved result')
 }
 await context.storageState({path:out+'/standards-state.json'})
 for(const index of [0,1]){
  await page.goto(base+'#/experiments')
  await page.getByRole('button',{name:'开始这项比较',exact:true}).nth(index).click()
  for(let i=0;i<2;i++)await page.getByRole('button',{name:'采用已完成的标准实验',exact:true}).first().click()
  await page.getByRole('heading',{name:'根据证据推荐制备方案',exact:true}).waitFor()
  await page.locator('.course-evidence-list .course-reading').first().click()
  await page.getByRole('textbox',{name:'路线比较结论',exact:true}).fill('结合本次结构与操作证据判断，两种方法的数值口径分别说明。')
  await page.getByRole('button',{name:'保存路线比较',exact:true}).click()
  assert.equal(await page.locator('.comparison-methods .route-principle').count(),2)
  await page.screenshot({path:out+'/comparison-'+index+'.png',fullPage:true})
  await checkpoint('cross-route comparison '+index+' preserves distinct source conditions')
 }
 await page.setViewportSize({width:390,height:844})
 await page.goto(base+'#/experiments')
 await page.locator('.route-map').waitFor()
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
 await page.screenshot({path:out+'/tasks-mobile.png',fullPage:true})
 await checkpoint('mobile route map has no page overflow')
 assert.deepEqual(errors,[])
}catch(error){await page.screenshot({path:out+'/failure.png',fullPage:true});console.error(error);console.log('ERRORS',errors);process.exitCode=1}
finally{await fs.writeFile(out+'/progress.json',JSON.stringify({milestones,errors,diagnostics},null,2));await browser.close()}
