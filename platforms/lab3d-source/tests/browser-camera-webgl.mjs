// Actual Chrome/Edge WebGL acceptance. Uses the existing accepted-operation fixtures and ONE app Store.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import path from 'node:path'
const app=process.env.LAB_PROJECT_URL??'http://10.70.160.64:5173/',debug=process.env.LAB_CHROME_DEBUG_URL??'http://127.0.0.1:9235'
const out=process.env.LAB_CAPTURE_DIR??path.resolve('artifacts/camera-policy')
await mkdir(out,{recursive:true})
const tab=await(await fetch(debug+'/json/new?about:blank',{method:'PUT'})).json()
const ws=new WebSocket(tab.webSocketDebuggerUrl);await new Promise(r=>ws.addEventListener('open',r,{once:true}))
let next=0;const pending=new Map(),errors=[],captures=[],checks=[]
ws.addEventListener('message',event=>{const data=JSON.parse(event.data);if(data.id){const task=pending.get(data.id);if(task){pending.delete(data.id);data.error?task.reject(Error(JSON.stringify(data.error))):task.resolve(data.result)}}else if(data.method==='Runtime.exceptionThrown')errors.push(data.params)})
const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++next;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}))})
const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value}
const delay=ms=>new Promise(r=>setTimeout(r,ms))
await send('Page.enable');await send('Runtime.enable');await send('Emulation.setDeviceMetricsOverride',{width:1366,height:768,deviceScaleFactor:1,mobile:false})
const data=await(await fetch(app+'node_modules/.cache/liquid-visual-fixtures.json')).json()
let current,gl
async function load(label){
 current=data.fixtures.find(f=>f.label===label);assert.ok(current,label)
 await send('Page.navigate',{url:'about:blank'});await delay(100)
 const seed=await send('Page.addScriptToEvaluateOnNewDocument',{source:'window.__cameraVisualToken='+JSON.stringify(label)+';localStorage.setItem("flavoglycolab.state.v1",'+JSON.stringify(JSON.stringify(current.document))+');sessionStorage.setItem("lab-teaching-tour-v1","seen")'})
 await send('Page.navigate',{url:app});await send('Page.bringToFront')
 for(let i=0;i<150;i++){if(await evaluate('window.__cameraVisualToken==='+JSON.stringify(label)+'&&!!window.labDebug'))break;await delay(40)}
 await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:seed.identifier});await delay(1200)
 gl=await evaluate('(()=>{const g=document.querySelector("#scene-viewport canvas").getContext("webgl2"),e=g?.getExtension("WEBGL_debug_renderer_info");return{available:!!g,renderer:g?g.getParameter(e?.UNMASKED_RENDERER_WEBGL??g.RENDERER):null}})()')
 if(!gl.available)throw Error('视觉验收未完成：没有真实WebGL')
}
const facts=()=>evaluate('JSON.stringify(window.labDebug.getSnapshot())')
const pose=()=>evaluate('window.labDebug.getLiquidDiagnostics('+JSON.stringify(current.containerId)+').render.camera')
function same(actual,expected){for(const key of ['position','target'])for(let i=0;i<3;i++)assert.ok(Math.abs(actual[key][i]-expected[key][i])<1e-10,key+' moved')}
async function click(selector){
 const p=await evaluate('(()=>{const e=document.querySelector('+JSON.stringify(selector)+');if(!e||e.disabled)throw Error("Missing/disabled "+'+JSON.stringify(selector)+');e.scrollIntoView({block:"nearest"});const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;if(!e.contains(document.elementFromPoint(x,y)))throw Error("Covered "+'+JSON.stringify(selector)+');return{x,y}})()')
 await send('Input.dispatchMouseEvent',{type:'mousePressed',...p,button:'left',clickCount:1});await send('Input.dispatchMouseEvent',{type:'mouseReleased',...p,button:'left',clickCount:1})
}
async function select(id){await evaluate('(()=>{const e=document.querySelector('+JSON.stringify('.bench-label[data-entity="'+id+'"]')+');if(!e)throw Error("entity "+'+JSON.stringify(id)+');e.click();return true})()')}
async function capture(label){
 await delay(1100)
 const r=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false,fromSurface:true}),file=label+'.png'
 await writeFile(path.join(out,file),Buffer.from(r.data,'base64'))
 captures.push({label,file,fixture:current.label,camera:await pose(),gl,mode:await evaluate('document.querySelector("#scene-viewport canvas").dataset.cameraMode')})
 console.log(JSON.stringify({capture:label,webgl:true}))
}
try{
 await load('r1-000ul');await capture('01-r1-overview')
 let before=await facts(),overview=await pose()
 await select('reagent:sop-R1_standard-buffer');await delay(150);same(await pose(),overview);assert.equal(await facts(),before)
 await click('[data-camera-reset]');await capture('02-r1-transfer-station')
 await click('[data-camera-free]');await click('[data-camera-zoom="in"]');await delay(400)
 const zoomed=await pose()
 await evaluate('(()=>{const input=document.querySelector("[data-volume-input=task]");input.value="10";input.dispatchEvent(new Event("change",{bubbles:true}));return true})()')
 same(await pose(),zoomed)
 await click('[data-guide-action]');await delay(1300);same(await pose(),zoomed)
 await click('[data-guide-action]');await delay(1400);same(await pose(),zoomed)
 await select('reagent:sop-R1_standard-quercetin')
 await evaluate('(()=>{const input=document.querySelector("[data-volume-input=task]");input.value="10";input.dispatchEvent(new Event("change",{bubbles:true}));return true})()')
 await click('[data-guide-action]');await delay(1300);await click('[data-guide-action]');await delay(1400)
 same(await pose(),zoomed)
 assert.equal(await evaluate('window.labDebug.getSnapshot().containers.find(c=>c.id==='+JSON.stringify(current.containerId)+').nominalVolumeUl.value'),20)
 checks.push({check:'ordinary-selection-neutral-and-two-accepted-additions-preserve-student-zoom',passed:true})
 before=await facts()
 await click('[data-liquid-closeup]');await capture('03-r1-liquid-inspection')
 await click('[data-camera-reset]');await delay(1100);same(await pose(),zoomed);assert.equal(await facts(),before)
 checks.push({check:'liquid-inspection-exact-return-and-no-fact-change',passed:true})
 await load('sample-100ul')
 before=await facts()
 await select(current.entityId);await click('[data-camera-reset]');await capture('04-r2-independent-heat-station')
 assert.equal(await facts(),before)
 // Explicitly chosen sample actions use the existing independent processing commands.
 await click('[data-open="samples"]')
 const heatSelector=await evaluate('(()=>{const b=[...document.querySelectorAll("[data-sample-action=heat]")].find(b=>b.dataset.sampleId==='+JSON.stringify(current.entityId.slice(7))+');if(!b)throw Error("No existing heat action");b.dataset.cameraHeatTarget="yes";return "[data-camera-heat-target=yes]"})()')
 await click(heatSelector)
 await click('[data-close-dialog]');await click('[data-camera-reset]');await capture('05-r2-heat-in-progress')
 const sampleId=current.entityId.slice(7)
 assert.equal(await evaluate('window.labDebug.getSnapshot().samples.find(s=>s.id==='+JSON.stringify(sampleId)+').status'),'quenching')
 checks.push({check:'R2-legal-independent-heat-start-via-existing-UI',passed:true})
 // Inspect HPLC without generating or calculating data.
 await click('[data-open="samples"]')
 async function sampleButton(action){
  await click('[data-sample-id='+JSON.stringify(sampleId)+'][data-sample-action='+JSON.stringify(action)+']')
 }
 await sampleButton('speed')
 const paused=await evaluate('window.labDebug.getSnapshot().samples.find(s=>s.id==='+JSON.stringify(sampleId)+').processingClock.status==="paused"')
 if(paused)await sampleButton('resume')
 for(let i=0;i<120;i++){
  const ready=await evaluate('(()=>{const s=window.labDebug.getSnapshot().samples.find(s=>s.id==='+JSON.stringify(sampleId)+');return s.processingClock.elapsedMs-s.quenchTimer.startedAtElapsedMs>=s.quenchTimer.durationMs})()')
  if(ready)break
  await delay(200)
 }
 await sampleButton('pause') // Explicit user pause isolates camera fact comparisons from natural sample time.
 await sampleButton('complete')
 await click('[data-close-dialog]');await click('[data-camera-reset]');await capture('06-r2-extraction-station')
 await click('[data-open="samples"]')
 for(const action of ['process-extraction','process-freeze_dry','process-methanol_reconstitution'])await sampleButton(action)
 await click('[data-close-dialog]');await click('[data-camera-reset]');await capture('07-r2-filtration-station')
 checks.push({check:'R2-independent-heating-and-processing-through-existing-UI',passed:true})
 before=await facts();await select('hplc');await click('[data-camera-inspect]')
 await capture('08-hplc-explicit-inspection');assert.equal(await facts(),before)
 await load('fermenter-working-700000ul');before=await facts();await click('[data-camera-overview]');await capture('09-fermenter-route-overview')
 assert.equal(await facts(),before)
 await load('flask-working-10000ul');await click('[data-camera-reset]');await capture('10-flask-operation-station')
 const baseline=await facts()
 await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});await capture('11-mobile-safe-frame');assert.equal(await facts(),baseline)
 assert.equal(errors.length,0,JSON.stringify(errors))
 await writeFile(path.join(out,'webgl-camera-report.json'),JSON.stringify({viewport:{width:1366,height:768},source:'explicit teaching fixtures; actual existing Store/UI; not measured laboratory data',captures,checks,errors},null,2))
 const html='<!doctype html><meta charset="utf-8"><title>镜头策略实际WebGL验收</title><style>body{margin:24px;background:#e8eef0;font:16px system-ui}img{max-width:100%;border:1px solid #617984}article{margin:24px 0}code{overflow-wrap:anywhere}</style><h1>镜头策略 · 实际WebGL截图</h1><p>'+gl.renderer+'</p><p>教学测试状态；未生成色谱、浓度或产量。桌面1366×768，末张为390×844。</p>'+captures.map(c=>'<article><h2>'+c.label+'</h2><img src="'+c.file+'"><p>'+c.mode+'</p></article>').join('')+'<a href="webgl-camera-report.json">验证数据</a>'
 await writeFile(path.join(out,'index.html'),html)
 console.log(JSON.stringify({captures:captures.length,checks,errors:errors.length,out}))
}finally{ws.close()}
