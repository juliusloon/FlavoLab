import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
const base=process.env.FRONTEND_URL||'http://10.70.160.64:8769/'
const out=process.env.FGL_TEST_OUTPUT||'/tmp/flavo-task095-batches'
await fs.mkdir(out,{recursive:true})
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
const context=await browser.newContext({storageState:'/tmp/flavo-task095-browser/standards-state.json',viewport:{width:1440,height:1000},reducedMotion:'reduce'})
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
   if(scene?.comparisonSamples){
    window.__sampleContinuity??={}
    for(const v of scene.comparisonSamples.filter(v=>v.role==='reaction')){
     const previous=window.__sampleContinuity[v.id]
     if(previous&&previous!==v.created)throw Error('sample object replaced '+v.id)
     window.__sampleContinuity[v.id]=v.created
     if(!v.visible)throw Error('selected sample hidden '+v.id)
    }
   }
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
 for(const [route,task] of [['r1-b','r1-b-acids'],['r2','r2-dose'],['r2-extension','r2-extension-feed']]){
  await page.goto(base+'#/experiments?view=prepare&route='+route+'&task='+task)
  if(route==='r2')await page.getByLabel('手动操作哪一组').selectOption('dose-240')
  await page.getByRole('button',{name:'进入 3D 实验台',exact:true}).click()
  await page.frameLocator('iframe').locator('canvas').waitFor()
  const child=page.frames().find(f=>f.url().includes('protocol=3'))
  await child.waitForFunction(()=>window.studentLabDebug?.getCourse()?.plan)
  const before=await child.evaluate(()=>({course:window.studentLabDebug.getCourse(),scene:window.studentLabDebug.getSceneDiagnostics()}))
  assert.equal(before.course.plan.groups.length,3)
  assert.equal(before.scene.comparisonSamples.filter(s=>s.role==='reaction').length,3)
  assert(before.course.commonPreparationPending)
  await child.locator('[data-playback=skip]').click({force:true})
  await page.waitForTimeout(700)
  const frames=await child.evaluate(()=>window.studentLabDebug.getSceneDiagnostics().commonFrameCount)
  for(let i=0;i<4;i++)await child.locator('[data-guide-details]').click()
  assert.equal(await child.evaluate(()=>window.studentLabDebug.getSceneDiagnostics().commonFrameCount),frames,'common framing should not restart on guide expansion')
  const token=await child.evaluate(()=>window.__continuityToken=Math.random())
  if(route==='r2'){
   await page.getByRole('button',{name:'全屏',exact:true}).click()
   assert(await page.evaluate(()=>Boolean(document.fullscreenElement)))
   await page.getByRole('button',{name:'退出全屏',exact:true}).click()
   assert.equal(await child.evaluate(()=>window.__continuityToken),token)
  }
  await page.screenshot({path:out+'/common-'+route+'.png'})
  diagnostics.push({route,before:before.scene})
  await drive(child)
  await page.waitForURL(u=>u.hash.includes('view=results'),{timeout:30000})
  const record=await page.evaluate(()=>{const id=new URLSearchParams(location.hash.split('?')[1]).get('run');return JSON.parse(localStorage.getItem('flavoglycolab.course.host.v1.'+id))})
  assert.equal(record.result.samples.length,3)
  if(route==='r2')assert.equal(record.plan.representativeSampleId,'B03')
  await page.screenshot({path:out+'/results-'+route+'.png',fullPage:true})
  await checkpoint(route+' three samples persist through common/changed additions and shared processing')
 }
 await page.goto(base+'#/experiments?view=prepare&route=r3&task=r3-time')
 await page.getByRole('button',{name:'分析已有时间序列',exact:true}).click()
 await page.getByRole('heading',{name:'实验结果与分析',exact:true}).waitFor()
 assert.equal(await page.locator('iframe').count(),0)
 assert(await page.getByText('反应时间分析',{exact:false}).count())
 await checkpoint('R4 time inquiry reuses acquired samples without restarting experiment')
 assert.deepEqual(errors,[])
}catch(error){await page.screenshot({path:out+'/failure.png',fullPage:true});console.error(error);console.log('ERRORS',errors);process.exitCode=1}
finally{await fs.writeFile(out+'/progress.json',JSON.stringify({milestones,errors,diagnostics},null,2));await browser.close()}
