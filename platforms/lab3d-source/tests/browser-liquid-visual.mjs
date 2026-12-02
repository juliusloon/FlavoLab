// Real Chrome/Edge WebGL capture. No browser automation dependency is added.
// Start a dedicated Chromium with --remote-debugging-port=9225, then set
// LAB_CHROME_DEBUG_URL, LAB_PROJECT_URL and LAB_CAPTURE_DIR if necessary.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import path from 'node:path'
const debug=process.env.LAB_CHROME_DEBUG_URL??'http://127.0.0.1:9225'
const app=process.env.LAB_PROJECT_URL??'http://10.70.160.64:5173/'
const out=process.env.LAB_CAPTURE_DIR??path.resolve('artifacts/liquid-visibility')
await mkdir(out,{recursive:true})
const tabs=await(await fetch(debug+'/json/list')).json()
const tab=tabs.find(t=>t.type==='page'&&t.url.startsWith(app))??await(await fetch(debug+'/json/new?about:blank',{method:'PUT'})).json()
const ws=new WebSocket(tab.webSocketDebuggerUrl);await new Promise(r=>ws.addEventListener('open',r,{once:true}))
let next=0;const pending=new Map(),errors=[]
ws.addEventListener('message',event=>{const data=JSON.parse(event.data);if(data.id){const task=pending.get(data.id);if(task){pending.delete(data.id);data.error?task.reject(Error(JSON.stringify(data.error))):task.resolve(data.result)}}else if(data.method==='Runtime.exceptionThrown')errors.push(data.params)})
const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++next;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}))})
const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value}
const delay=ms=>new Promise(r=>setTimeout(r,ms))
await send('Page.enable');await send('Runtime.enable');await send('Emulation.setDeviceMetricsOverride',{width:1366,height:768,deviceScaleFactor:1,mobile:false})
const raw=await fetch(app+'node_modules/.cache/liquid-visual-fixtures.json');assert.equal(raw.ok,true,'Run create-liquid-visual-fixtures.mjs first')
const data=await raw.json(),captures=[],live=[]
const filter=process.env.LAB_CAPTURE_FILTER
async function saveImage(label,clip){
 const result=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false,fromSurface:true,...(clip?{clip:{...clip,scale:1}}:{})})
 const name=label+(clip?'-canvas':'')+'.png';await writeFile(path.join(out,name),Buffer.from(result.data,'base64'));return name
}
async function click(selector){
 const point=await evaluate('(()=>{const e=document.querySelector('+JSON.stringify(selector)+');if(!e||e.disabled)throw Error("Missing or disabled "+'+JSON.stringify(selector)+');e.scrollIntoView({block:"center",inline:"nearest"});const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;if(!e.contains(document.elementFromPoint(x,y)))throw Error("Covered "+'+JSON.stringify(selector)+');return{x,y}})()')
 await send('Input.dispatchMouseEvent',{type:'mousePressed',...point,button:'left',clickCount:1});await send('Input.dispatchMouseEvent',{type:'mouseReleased',...point,button:'left',clickCount:1})
}

async function liveDose(role){
 const selector='.current-tool [data-entity="reagent:sop-R1_standard-'+role+'"]'
 await evaluate('(()=>{const source=document.querySelector('+JSON.stringify(selector)+');if(!source)throw Error("Missing source");source.click();const input=document.querySelector("[data-volume-input=task]");input.value="10";input.dispatchEvent(new Event("change",{bubbles:true}));const b=document.querySelector("[data-guide-action]");if(!b||b.disabled)throw Error("Aspiration unavailable");b.click();return true})()')
}
async function recordTransition(action,containerId,from,to,label){
 const rows=await evaluate('new Promise((resolve,reject)=>{const rows=[],start=performance.now();function tick(){const d=window.labDebug.getLiquidDiagnostics('+JSON.stringify(containerId)+');rows.push({time:performance.now()-start,fraction:d.displayedFraction,volume:d.volume,mesh:d.visibility.mesh,renderFrames:d.render.frames});if(performance.now()-start<850)requestAnimationFrame(tick);else resolve(rows)}requestAnimationFrame(tick);setTimeout(()=>{try{'+action+'}catch(error){reject(error)}},30)})')
 assert.ok(rows.length>8);assert.ok(rows.some(r=>r.fraction>Math.min(from,to)+1e-8&&r.fraction<Math.max(from,to)-1e-8),'No intermediate rendered volume')
 assert.ok(Math.abs(rows.at(-1).fraction-to)<1e-8)
 for(let i=1;i<rows.length;i++)assert.ok(to>from?rows[i].fraction>=rows[i-1].fraction-1e-12:rows[i].fraction<=rows[i-1].fraction+1e-12,'Non-monotonic liquid animation')
 live.push({label,rows});console.log(JSON.stringify({live:label,frames:rows.length,from,to,monotonic:true,realWebGL:true}))
}

try{
 for(const fixture of data.fixtures.filter(f=>!filter||f.label.includes(filter))){
  // Navigate away first: the previous app's pagehide flush must precede installing a fixture.
  await send('Page.navigate',{url:'about:blank'});for(let i=0;i<100;i++){if(await evaluate('location.href===\"about:blank\"'))break;await delay(20)}
  const seed=await send('Page.addScriptToEvaluateOnNewDocument',{source:'window.__liquidVisualToken='+JSON.stringify(fixture.label)+';try{localStorage.setItem("flavoglycolab.state.v1",'+JSON.stringify(JSON.stringify(fixture.document))+');sessionStorage.setItem("lab-teaching-tour-v1","seen")}catch{}'})
  await send('Page.navigate',{url:app});await send('Page.bringToFront')
  for(let i=0;i<100;i++){if(await evaluate('window.__liquidVisualToken==='+JSON.stringify(fixture.label)+'&&!!window.labDebug?.getLiquidDiagnostics'))break;await delay(40)}
  await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:seed.identifier})
  assert.equal(await evaluate('!!window.labDebug?.getLiquidDiagnostics'),true)
  const gl=await evaluate('(()=>{const c=document.querySelector("#scene-viewport canvas"),g=c.getContext("webgl2"),e=g?.getExtension("WEBGL_debug_renderer_info");return{available:!!g,fallback:!!document.querySelector("#viewport-unavailable"),renderer:g?g.getParameter(e?.UNMASKED_RENDERER_WEBGL??g.RENDERER):null,version:g?g.getParameter(g.VERSION):null}})()')
  if(!gl.available||gl.fallback)throw Error('视觉验收未完成：真实 WebGL 不可用')
  await evaluate('(()=>{const e=document.querySelector('+JSON.stringify('.bench-label[data-entity="'+fixture.entityId+'"]')+');if(!e)throw Error("Missing actual model");e.click();return true})()')
  const before=await evaluate('JSON.stringify(window.labDebug.getSnapshot())')
  await click('[data-liquid-closeup]');await delay(1000)
  const after=await evaluate('JSON.stringify(window.labDebug.getSnapshot())')
  assert.equal(after,before,'Camera inspection changed experiment facts')
  const diagnostics=await evaluate('window.labDebug.getLiquidDiagnostics('+JSON.stringify(fixture.containerId)+')')
  assert.equal(diagnostics.volume,fixture.expectedVolume);assert.equal(diagnostics.capacity,fixture.capacityUl);assert.equal(diagnostics.modelCapacityUl,fixture.capacityUl)
  assert.equal(diagnostics.materialMode,'teaching_clarity');assert.equal(diagnostics.render.webgl,true);assert.ok(diagnostics.render.frames>0)
  if(fixture.expectedVolume===null){assert.equal(diagnostics.state,'unknown');assert.equal(diagnostics.displayedFraction,null);assert.equal(diagnostics.worldHeight,null);assert.equal(diagnostics.visibility.mesh,false)}
  else{
   assert.ok(Math.abs(diagnostics.fraction-fixture.expectedVolume/fixture.capacityUl)<1e-12)
   assert.ok(Math.abs(diagnostics.displayedFraction-diagnostics.fraction)<1e-9)
   assert.equal(diagnostics.state,fixture.expectedVolume===0?'empty':'contains_liquid')
   assert.equal(diagnostics.visibility.mesh,fixture.expectedVolume>0)
   assert.equal(diagnostics.visibility.surface,fixture.expectedVolume>0)
   if(fixture.expectedVolume>0){assert.equal(diagnostics.visibility.drawEligible,true);assert.ok(Math.abs(diagnostics.clippingPlane.distanceToSurface)<1e-8)}
  }
  const rect=await evaluate('(()=>{const r=document.querySelector("#scene-viewport").getBoundingClientRect();return{x:r.x,y:r.y,width:r.width,height:r.height}})()')
  const full=await saveImage(fixture.label),canvas=await saveImage(fixture.label,rect)
  captures.push({label:fixture.label,meaning:fixture.meaning,routeMode:fixture.routeMode,full,canvas,gl,diagnostics})

  if(process.env.LAB_VISUAL_LIVE==='1'&&fixture.label==='r1-000ul'){
   await liveDose('buffer')
   await recordTransition('document.querySelector("[data-guide-action]").click()',fixture.containerId,0,.05,'first-addition-10ul')
   await liveDose('quercetin')
   await recordTransition('document.querySelector("[data-guide-action]").click()',fixture.containerId,.05,.1,'second-addition-no-reset')
   assert.equal(await evaluate('window.labDebug.getSnapshot().containers.find(c=>c.id==='+JSON.stringify(fixture.containerId)+').nominalVolumeUl.value'),20)

   const ownBefore=await evaluate('window.labDebug.getSnapshot()')
   const own=ownBefore.containers.find(c=>c.id===fixture.containerId),run=ownBefore.runs.find(r=>r.id===own.runId)
   const other=ownBefore.containers.find(c=>c.runId===run.id&&c.groupId!==own.groupId)
   await evaluate('document.querySelector('+JSON.stringify('[data-group="'+other.groupId+'"]')+').click()');await delay(100)
   assert.equal((await evaluate('window.labDebug.getLiquidDiagnostics('+JSON.stringify(other.id)+')')).displayedFraction,0)
   await evaluate('document.querySelector('+JSON.stringify('[data-group="'+own.groupId+'"]')+').click()');await delay(100)
   assert.equal((await evaluate('window.labDebug.getLiquidDiagnostics('+JSON.stringify(own.id)+')')).displayedFraction,.1)
   assert.deepEqual(await evaluate('window.labDebug.getSnapshot()'),ownBefore)
   await evaluate('document.querySelector("[data-route=R2]").click()');await delay(100)
   assert.equal((await evaluate('window.labDebug.getLiquidDiagnostics('+JSON.stringify(own.id)+')')).rendered,false)
   await evaluate('document.querySelector("[data-route=R1]").click()');await delay(100)
   assert.deepEqual((await evaluate('window.labDebug.getSnapshot()')).containers.filter(c=>c.runId===run.id),ownBefore.containers.filter(c=>c.runId===run.id))
   await evaluate('document.querySelector("[data-save]").click()')
   await send('Page.reload',{ignoreCache:true})
   for(let i=0;i<100;i++){if(await evaluate('window.__liquidVisualToken===undefined&&!!window.labDebug?.getLiquidDiagnostics'))break;await delay(40)}
   const restored=await evaluate('window.labDebug.getLiquidDiagnostics('+JSON.stringify(own.id)+')')
   assert.equal(restored.volume,20);assert.equal(restored.displayedFraction,.1)
   assert.equal((await evaluate('window.labDebug.getSnapshot()')).operationHistory.filter(o=>o.action.runId===run.id&&o.action.type==='ledger.add').length,2)
   live.push({label:'actual-GPU-group-route-refresh',groupIsolation:true,routeRestoration:true,restoredVolume:20,noReplay:true})

  }
  if(process.env.LAB_VISUAL_LIVE==='1'&&fixture.label==='r1-running-100ul'){
   await evaluate('(()=>{document.querySelector("[data-open=samples]").click();const input=document.querySelector("[data-volume-input=sample]");input.value="100";input.dispatchEvent(new Event("change",{bubbles:true}));if(document.querySelector("[data-sample-collect]").disabled)throw Error("Sampling unavailable");return true})()')
   await recordTransition('document.querySelector("[data-sample-collect]").click();document.querySelector("[data-close-dialog]").click()',fixture.containerId,.5,0,'accepted-sampling-drains-source')
   assert.equal(await evaluate('window.labDebug.getSnapshot().containers.find(c=>c.id==='+JSON.stringify(fixture.containerId)+').nominalVolumeUl.value'),0)
  }

  console.log(JSON.stringify({capture:fixture.label,volume:diagnostics.volume,capacity:diagnostics.capacity,fraction:diagnostics.fraction,height:diagnostics.worldHeight,webgl:true,renderer:gl.renderer}))
 }
 // Compare same-profile 0/10/50/100 groups at exactly the same scale and direction.
 for(const prefix of['r1','r2','sample','flask','fermenter']){
  const sequence=captures.filter(c=>new RegExp('^'+prefix+'-(000|010|050|100)ul$').test(c.label)).sort((a,b)=>a.diagnostics.volume-b.diagnostics.volume)
  if(sequence.length!==4)continue
  const offset=c=>c.diagnostics.render.camera.position.map((v,i)=>v-c.diagnostics.render.camera.target[i])
  const first=offset(sequence[0]);let height=-1
  for(const image of sequence){
   assert.ok(image.diagnostics.worldHeight>=height);height=image.diagnostics.worldHeight
   offset(image).forEach((v,i)=>assert.ok(Math.abs(v-first[i])<1e-5,prefix+' framing changed'))
  }
 }
 assert.deepEqual(errors,[])
 const report={source:data.source,realWebGL:true,fixtureMethod:'existing Store accepted commands, existing schema validation and paused restore; no hand-edited balances',captures,live,errors}
 await writeFile(path.join(out,'webgl-capture-report'+(filter?'-'+filter:'')+'.json'),JSON.stringify(report,null,2))
 console.log(JSON.stringify({captured:captures.length,out,realWebGL:true,errors:errors.length,manualPixelReviewRequired:true}))
}finally{ws.close()}
