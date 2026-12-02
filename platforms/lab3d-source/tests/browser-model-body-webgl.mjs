// Real production models, native Chrome pointer input, no DOM dosing or dispatch calls.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import path from 'node:path'
const app=process.env.LAB_PROJECT_URL??'http://10.70.160.64:5173/',debug=process.env.LAB_CHROME_DEBUG_URL??'http://127.0.0.1:9245',out=process.env.LAB_CAPTURE_DIR??path.resolve('artifacts/model-interaction')
await mkdir(out,{recursive:true})
const tab=await(await fetch(debug+'/json/new?about:blank',{method:'PUT'})).json(),ws=new WebSocket(tab.webSocketDebuggerUrl)
await new Promise(r=>ws.addEventListener('open',r,{once:true}))
let seq=0;const pending=new Map(),errors=[],steps=[],images=[]
ws.addEventListener('message',e=>{const d=JSON.parse(e.data);if(d.id){const p=pending.get(d.id);if(p){pending.delete(d.id);d.error?p.reject(Error(JSON.stringify(d.error))):p.resolve(d.result)}}else if(d.method==='Runtime.exceptionThrown')errors.push(d.params)})
const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq,timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP timed out: '+method))},30000);pending.set(id,{resolve:value=>{clearTimeout(timer);resolve(value)},reject:error=>{clearTimeout(timer);reject(error)}});ws.send(JSON.stringify({id,method,params}))})
ws.addEventListener('close',()=>{for(const p of pending.values())p.reject(Error('Browser connection closed'));pending.clear()})
const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value}
const delay=ms=>new Promise(r=>setTimeout(r,ms))
await send('Page.enable');await send('Runtime.enable');await send('Emulation.setDeviceMetricsOverride',{width:1366,height:768,deviceScaleFactor:1,mobile:false})
const fixtures=await(await fetch(app+'node_modules/.cache/liquid-visual-fixtures.json')).json(),fixture=fixtures.fixtures.find(f=>f.label==='r1-000ul')
const seed=await send('Page.addScriptToEvaluateOnNewDocument',{source:'localStorage.setItem("flavoglycolab.state.v1",'+JSON.stringify(JSON.stringify(fixture.document))+');sessionStorage.setItem("lab-teaching-tour-v1","seen")'})
await send('Page.navigate',{url:app});await send('Page.bringToFront')
for(let i=0;i<150;i++){if(await evaluate('!!window.labDebug?.getInteractionDiagnostics'))break;await delay(40)}
await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:seed.identifier})
await delay(1200)
const facts=()=>evaluate('window.labDebug.getSnapshot()'),diag=()=>evaluate('window.labDebug.getInteractionDiagnostics()')
async function waitIdle(){
 for(let i=0;i<200;i++){const d=await diag();if(!d.busy){await delay(150);return}await delay(40)}
 throw Error('Physical feedback did not settle')
}
async function waitForMotion(phase){
 for(let i=0;i<100;i++){const d=await diag();if(d.pipette.motionPhase===phase)return d;await delay(15)}
 throw Error('Missing physical animation phase: '+phase)
}
async function mouse(point,type='click'){
 assert.ok(point?.visible,'3D point outside viewport: '+JSON.stringify(point))
 const x=point.x,y=point.y
 await send('Input.dispatchMouseEvent',{type:'mouseMoved',x,y})
 if(type==='down'||type==='click')await send('Input.dispatchMouseEvent',{type:'mousePressed',x,y,button:'left',clickCount:1})
 if(type==='up'||type==='click')await send('Input.dispatchMouseEvent',{type:'mouseReleased',x,y,button:'left',clickCount:1})
 await delay(100)
}
async function toolbar(selector){
 const r=await evaluate('(()=>{const e=document.querySelector('+JSON.stringify(selector)+');if(!e)throw Error("Toolbar unavailable");const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2,visible:true}})()')
 await mouse(r);await delay(1000)
}
async function entity(id){const d=await diag(),e=d.entities.find(e=>e.id===id);assert.ok(e,'No actual entity '+id);await mouse(e.point)}
async function control(id,allowDisabled=false){
 const d=await diag(),c=d.controls.find(c=>c.id===id);assert.ok(c,'No actual model control '+id+'; have '+d.controls.map(c=>c.id).join(','))
 assert.ok(allowDisabled||c.enabled,'Disabled model control '+id)
 await mouse(c.point);return c
}
async function dismissError(){
 const p=await evaluate('(()=>{const e=document.querySelector(".teaching-rejection");if(!e||e.hidden)return null;const b=e.querySelector("button:last-of-type"),r=b.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2,visible:true}})()')
 if(p)await mouse(p)
}
async function dragToolTo(targetId){
 const d=await diag(),from=d.entities.find(e=>e.id==='pipette').point,to=d.entities.find(e=>e.id===targetId).mouth
 assert.ok(from.visible&&to.visible,'Drag anchors outside viewport')
 const before=await evaluate('window.labDebug.getLiquidDiagnostics('+JSON.stringify(fixture.containerId)+').render.camera')
 await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:from.x,y:from.y})
 await send('Input.dispatchMouseEvent',{type:'mousePressed',x:from.x,y:from.y,button:'left',buttons:1,clickCount:1})
 for(let i=1;i<=12;i++){await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:from.x+(to.x-from.x)*i/12,y:from.y+(to.y-from.y)*i/12,button:'left',buttons:1});await delay(20)}
 await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:to.x,y:to.y,button:'left',clickCount:1})
 const after=await evaluate('window.labDebug.getLiquidDiagnostics('+JSON.stringify(fixture.containerId)+').render.camera')
 for(const key of ['position','target'])for(let i=0;i<3;i++)assert.ok(Math.abs(before[key][i]-after[key][i])<1e-10,'Drag changed camera')
 await waitIdle();await delay(350)
}
async function capture(name){
 const r=await send('Page.captureScreenshot',{format:'png',fromSurface:true,captureBeyondViewport:false})
 await writeFile(path.join(out,name+'.png'),Buffer.from(r.data,'base64'));images.push(name+'.png')
}
const ledger=s=>s.containers.find(c=>c.id===fixture.containerId)
const gl=await evaluate('(()=>{const g=document.querySelector("#scene-viewport canvas").getContext("webgl2"),e=g?.getExtension("WEBGL_debug_renderer_info");return{available:!!g,renderer:g?g.getParameter(e?.UNMASKED_RENDERER_WEBGL??g.RENDERER):null}})()')
assert.equal(gl.available,true,'视觉验收未完成')
try{
 await entity('reagent:sop-R1_standard-buffer');await toolbar('[data-camera-reset]');await capture('01-model-preparation-controls')
 // No tip/cap: explicit model control rejects and cannot mint any successful Store receipt.
 await control('model-volume-10')
 const blocked=await facts();await control('popup-source-aspirate',true);assert.deepEqual(await facts(),blocked)
 steps.push({check:'no-clean-tip-rejected',passed:true})
 await dismissError();await dragToolTo('tip-box');assert.equal((await diag()).preparation.tipAttached,true)
 steps.push({check:'native-drag-clean-tip-attachment',passed:true})
 await control('cap-reagent:sop-R1_standard-buffer');await control('cap-reaction')
 const recipe=[['buffer',10],['quercetin',10],['sucrose',20],['udp',5],['ugt',5],['sus',5],['water',20],['water',20],['water',5]]
 for(const [index,[role,volume]]of recipe.entries()){
  const id='reagent:sop-R1_standard-'+role
  await entity(id)
  if(role==='ugt'||role==='sus'){
   // Ice handling uses the real existing retrieval control/intent, not a forged history record.
   const d=await diag(),retrieve=d.controls.find(c=>c.id==='popup-source-retrieve')
   if(!retrieve)throw Error('Enzyme retrieval model entry missing')
   await control('popup-source-retrieve');await waitIdle()
  }
  await control('model-volume-'+volume)
  const d=await diag()
  if(!d.preparation.tipAttached||d.preparation.tipSourceLotId&&d.preparation.tipSourceLotId!==id.slice(8)){await control('pipette-tip');await waitIdle()}
  if(!d.preparation.openEntityIds.includes(id))await control('cap-'+id)
  const before=await facts(),priorVolume=ledger(before).nominalVolumeUl.value,stock=before.reagentLots.find(l=>l.id===id.slice(8)).availableVolumeUl
  if(index===0)await dragToolTo(id);else{await control('popup-source-aspirate');if(index===1){const physical=await waitForMotion('aspirating');for(const i of [0,2])assert.ok(Math.abs(physical.pipette.tipWorld[i]-physical.pipette.sourceMouth[i])<1e-6,'Tip missed actual bottle mouth');await capture('03-tip-immersed-source');steps.push({check:'accepted-aspiration-tip-at-source-mouth',passed:true})}await waitIdle()}
  const aspirated=await facts();assert.equal(ledger(aspirated).nominalVolumeUl.value,priorVolume);assert.equal(aspirated.reagentLots.find(l=>l.id===id.slice(8)).availableVolumeUl,stock)
  assert.ok((await diag()).pipette.liquid>0)
  if(index===0){
   const pending=await facts();await dragToolTo('equipment');assert.deepEqual(await facts(),pending);await dismissError()
   steps.push({check:'wrong-target-native-drag-no-stock-or-volume-change',passed:true})
   await dragToolTo('reaction')
  }else{
   await entity('pipette');const c=await control('popup-pipette-dispense')
   if(index===1){const once=await facts();await mouse(c.point);assert.deepEqual(await facts(),once);await dismissError();steps.push({check:'repeated-model-dispense-no-double-addition',passed:true})}
   await waitIdle()
  }
  await delay(500)
  const after=await facts(),now=ledger(after).nominalVolumeUl.value
  assert.equal(now,priorVolume+volume);assert.equal(after.reagentLots.find(l=>l.id===id.slice(8)).availableVolumeUl,stock-volume)
  assert.equal(after.operationHistory.filter(o=>o.result.accepted&&o.action.type==='ledger.add'&&o.action.payload.containerId===fixture.containerId).length,index+1)
  steps.push({role,volume,priorVolume,resultVolume:now,stockBefore:stock,stockAfter:stock-volume,lastOperation:after.operationHistory.at(-1)?.action.id})
  console.log(JSON.stringify(steps.at(-1)))
  if([0,4,8].includes(index))await capture('dose-'+index+'-'+now+'ul')
 }
 const final=await facts()
 assert.equal(ledger(final).nominalVolumeUl.value,100);assert.equal(final.analysisResults.length,0);assert.equal(errors.length,0,JSON.stringify(errors))
 await capture('02-r1-complete-group-100ul')
 await writeFile(path.join(out,'model-body-webgl-report.json'),JSON.stringify({gl,steps,images,errors,business:final,notice:'Explicit teaching fixture; only native 3D body/control input for dosing. No bottom dosing actions.'},null,2))
 await writeFile(path.join(out,'index.html'),'<!doctype html><meta charset="utf-8"><title>模型本体配液实测</title><style>body{font:16px system-ui;margin:24px;background:#e5ecee}img{max-width:100%}</style><h1>真实WebGL · 模型本体R1配液</h1><p>'+gl.renderer+'</p>'+images.map(file=>'<h2>'+file+'</h2><img src="'+file+'">').join('')+'<a href="model-body-webgl-report.json">库存、体积与操作记录</a>')
 console.log(JSON.stringify({webgl:true,completedGroupVolume:100,images:images.length,errors:errors.length,out}))
}finally{ws.close();await fetch(debug+'/json/close/'+tab.id).catch(()=>{})}
