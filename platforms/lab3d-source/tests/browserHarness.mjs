import { spawn } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import assert from 'node:assert/strict'

export async function withBrowser(name, run) {
  const profile=homedir()+'/snap/firefox/common/preset-'+name+'-'+process.pid
  await mkdir(profile,{recursive:true})
  await mkdir(profile+'/downloads',{recursive:true})
  await writeFile(profile+'/user.js',[
    'user_pref("browser.download.folderList", 2);',
    'user_pref("browser.download.dir", '+JSON.stringify(profile+'/downloads')+');',
    'user_pref("browser.download.useDownloadDir", true);',
    'user_pref("browser.helperApps.neverAsk.saveToDisk", "application/json");',
    'user_pref("webgl.disabled", false);',
    'user_pref("webgl.force-enabled", true);',
    'user_pref("webgl.enable-webgl2", true);',
    'user_pref("gfx.webrender.software", true);',
  ].join('\n'))
  const browser=spawn('firefox',['--headless','--no-remote','--profile',profile,'--remote-debugging-port=9223'],{
    detached:true,stdio:['ignore','pipe','pipe'],env:{...process.env,LIBGL_ALWAYS_SOFTWARE:'1'},
  })
  let output='',ws,next=0
  const pending=new Map(),logs=[]
  browser.stderr.on('data',b=>output+=b.toString())
  const deadline=setTimeout(()=>{try{process.kill(-browser.pid,'SIGTERM')}catch{};console.error(name+' timed out');process.exit(1)},55000)
  function command(method,params={}){
    return new Promise((resolve,reject)=>{const id=++next;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}))})
  }
  try{
    for(let i=0;i<70;i++){
      try{ws=await new Promise((resolve,reject)=>{const s=new WebSocket('ws://127.0.0.1:9223/session');s.addEventListener('open',()=>resolve(s),{once:true});s.addEventListener('error',reject,{once:true})});break}
      catch{await new Promise(r=>setTimeout(r,200))}
    }
    if(!ws)throw Error(output.slice(-2000))
    ws.addEventListener('message',event=>{const value=JSON.parse(event.data);if(value.id){const p=pending.get(value.id);if(p){pending.delete(value.id);value.type==='error'?p.reject(Error(JSON.stringify(value))):p.resolve(value.result)}}else if(value.method==='log.entryAdded')logs.push(value.params)})
    await command('session.new',{capabilities:{}})
    await command('session.subscribe',{events:['log.entryAdded']})
    const {context}=await command('browsingContext.create',{type:'tab'})
    await command('browsingContext.setViewport',{context,viewport:{width:1440,height:900},devicePixelRatio:1})
    await command('browsingContext.navigate',{context,url:'http://10.70.160.64:5173/',wait:'complete'})
    async function evaluate(expression){
      const r=await command('script.evaluate',{target:{context},awaitPromise:true,expression})
      if(r.type!=='success')throw Error(JSON.stringify(r))
      return JSON.parse(r.result.value)
    }
    async function delay(ms=600){return evaluate('new Promise(resolve=>setTimeout(()=>resolve(JSON.stringify(true)),'+ms+'))')}
    async function click(selector){
      // Exercise the real disclosure controls before an auxiliary action, just as a student would.
      const disclosure=await evaluate('JSON.stringify((()=>{const e=document.querySelector('+JSON.stringify(selector)+');if(!e)return null;if(e.closest("#record-notebook")?.inert)return "[data-open-notebook]";let node=e.parentElement,closed=null;const ownSummary=e.closest("summary")?.parentElement;while(node){if(node instanceof HTMLDetailsElement&&!node.open&&node!==ownSummary)closed=node;node=node.parentElement}if(!closed)return null;closed.dataset.browserDisclosure="current";return "details[data-browser-disclosure=current]>summary"})())')
      if(disclosure){await click(disclosure);if(disclosure==='[data-open-notebook]')await delay(250);await evaluate('JSON.stringify((document.querySelector("[data-browser-disclosure]")?.removeAttribute("data-browser-disclosure"),true))');return click(selector)}
      const p=await evaluate('JSON.stringify((()=>{const e=document.querySelector('+JSON.stringify(selector)+');if(!e||e.disabled)throw Error("Missing or disabled: "+'+JSON.stringify(selector)+');e.scrollIntoView({block:"center",inline:"nearest"});const r=e.getBoundingClientRect(),x=Math.round(r.x+r.width/2),y=Math.round(r.y+r.height/2);if(!e.contains(document.elementFromPoint(x,y)))throw Error("Covered: "+'+JSON.stringify(selector)+');return{x,y}})())')
      await command('input.performActions',{context,actions:[{type:'pointer',id:'mouse',parameters:{pointerType:'mouse'},actions:[{type:'pointerMove',x:p.x,y:p.y,duration:0,origin:'viewport'},{type:'pointerDown',button:0},{type:'pointerUp',button:0}]}]})
    }
    async function at(x,y,actions){
      await command('input.performActions',{context,actions:[{type:'pointer',id:'mouse',parameters:{pointerType:'mouse'},actions:[{type:'pointerMove',x:Math.round(x),y:Math.round(y),duration:0,origin:'viewport'},...actions]}]})
    }
    await delay(1000)
    await evaluate('JSON.stringify((()=>{const original=console.error.bind(console);console.error=(...args)=>original(...args.map(value=>value instanceof Error?value.stack:value));return true})())')
    async function prepareTransfer(){
     const state=await evaluate('JSON.stringify(window.labDebug.getInteractionDiagnostics())')
     if(!state.preparation)return
     const sourceCap=state.controls.find(c=>c.id.startsWith('cap-reagent:')),lotId=sourceCap?.id.slice('cap-reagent:'.length)
     if(state.controls.some(c=>c.id==="pipette-tip")&&(!state.preparation.tipAttached||state.preparation.tipSourceLotId&&state.preparation.tipSourceLotId!==lotId))await click('[data-presented-control="pipette-tip"]')
     for(const c of state.controls.filter(c=>c.id.startsWith('cap-')))if(!state.preparation.openEntityIds.includes(c.id.slice(4)))await click('[data-presented-control='+JSON.stringify(c.id)+']')
    }
    const startup=await evaluate('JSON.stringify({ready:!!document.getElementById("lab-shell"),error:document.getElementById("startup-error")?.textContent??null,webgl:!document.getElementById("viewport-unavailable"),forms:document.querySelectorAll("select,form,input[type=number]:not([data-volume-input])").length,debug:!!window.labDebug})')
    assert.equal(startup.ready,true);assert.equal(startup.error,null);assert.equal(startup.forms,0);assert.equal(startup.debug,true)
    const api={evaluate,click,delay,command,context,at,startup,logs,profile,
      async begin(){await click('[data-open="intro"]');await click('[data-command="begin-practice"]');await delay(100)},
      async select(entityId){await click('.bench-label[data-entity='+JSON.stringify(entityId)+']')},
      prepareTransfer,
      async dose(role,volume,mode='R1_standard'){
       await click('.bench-label[data-entity="reagent:sop-'+mode+'-'+role+'"]')
       const take=await evaluate('JSON.stringify(!!document.querySelector("[data-command=retrieve-enzyme]:not(:disabled)"))')
       if(take)await click('[data-command="retrieve-enzyme"]')
       await click('[data-presented-control="model-volume-'+volume+'"]');await prepareTransfer()
       await click('[data-dose="'+volume+'"]')
       const dispense=await evaluate('JSON.stringify(!!document.querySelector("[data-command=dispense]:not(:disabled)"))')
       if(dispense)await click('[data-command="dispense"]')
       await delay(560)
      },
      async volume(value,where='task'){
       await click('[data-volume-input="'+where+'"]')
       const sequence=[{type:'keyDown',value:'\uE009'},{type:'keyDown',value:'a'},{type:'keyUp',value:'a'},{type:'keyUp',value:'\uE009'},...String(value).split('').flatMap(value=>[{type:'keyDown',value},{type:'keyUp',value}]),{type:'keyDown',value:'\uE007'},{type:'keyUp',value:'\uE007'}]
       await command('input.performActions',{context,actions:[{type:'key',id:'volume-keyboard',actions:sequence}]});if(where==='task')await prepareTransfer()
      },
      async close(){await click('[data-close-dialog]')},
      async snapshot(){return evaluate('JSON.stringify(window.labDebug.getSnapshot())')},
      async screenshot(path){const r=await command('browsingContext.captureScreenshot',{context});await writeFile(path,Buffer.from(r.data,'base64'))},
    }
    await run(api)
    const errors=logs.filter(l=>l.level==='error'||l.type==='javascript')
    assert.deepEqual(errors,[],'Unexpected browser errors: '+JSON.stringify(errors))
    console.log(JSON.stringify({probe:name,startup,errors:errors.length}))
  }catch(error){console.error(output.slice(-2000));console.error(JSON.stringify(logs.filter(l=>l.level==='error'||l.type==='javascript')));throw error}
  finally{clearTimeout(deadline);ws?.close();try{process.kill(-browser.pid,'SIGTERM')}catch{}}
}
export async function useReview(api){
 if(await api.evaluate('JSON.stringify(document.querySelector("button[data-guide-mode]").getAttribute("aria-pressed")==="true")'))await api.click('button[data-guide-mode]')
 if(await api.evaluate('JSON.stringify(!document.querySelector("[data-legacy-controls]").open)'))await api.click('[data-legacy-controls]>summary')
}
export async function guideStep(api){
 await api.click('button[data-guide-mode]')
 const text=await api.evaluate('JSON.stringify(document.querySelector(".guide-card-status").textContent)')
 await useReview(api);return text
}
export async function prepareGroup(api, mode='R1_standard',control=false){
  await useReview(api)
  const doses=mode==='R2_hydrolysis'?[['buffer',1000],['rutin',1000],['dmso',500],...(!control?[['rhamnosidase',200]]:[]),['water',5000],['water',1000],['water',1000],...(!control?[['water',200],['water',100]]:[['water',500]])]:
    [['buffer',10],['quercetin',10],['sucrose',20],['udp',5],...(!control?[['ugt',5],['sus',5]]:[]),['water',20],['water',20],['water',5],...(control?[['water',10]]:[])]
  for(const [role,volume]of doses){
    if(role==='rutin'){
      await api.select('reaction')
      await api.click('[data-command="scheme"]');await api.click('[data-command="scheme-methods"]')
    }
    await api.dose(role,volume,mode)
  }
  await api.click('button[data-guide-mode]')
  await api.click('[data-guide-action]') // accepted mix
  await api.click('[data-guide-action]') // accepted placement
  await api.evaluate('JSON.stringify((document.querySelector("[data-fold=controls]").open=true,true))')
  await api.click('[data-presented-control="device-reference"]')
  await api.click('[data-guide-action]') // accepted saved conditions
  const state=await api.snapshot(),run=state.runs.findLast(r=>r.dataKind==='teaching_fixture'&&r.routeMode===mode)
  if(run&&state.groups.filter(g=>g.runId===run.id).every(g=>g.preparation.conditionsConfigured))await confirmBrowserPlan(api)
  await useReview(api)
}

export async function confirmBrowserPlan(api){
 await api.click('[data-open="timeline"]')
 await api.click('[data-view-plan]')
 const gids=await api.evaluate('JSON.stringify([...document.querySelectorAll("[data-plan-metadata] [name=requiredGroup]")].map(i=>i.value))')
 const state=await api.snapshot(),run=state.runs.find(r=>r.groupIds.includes(gids[0]))
 await api.evaluate('JSON.stringify((()=>{const f=document.querySelector("[data-plan-metadata]");f.querySelector("[name=sampling][value=serial]").checked=true;f.querySelector("[name=originConfirmed]").checked=true;f.querySelector("[name=basis]").value="浏览器回归教师配置：明确时点与体积，不作为文献复现配方";return true})())')
 async function add(type,container,index){
  const values={type,target:container.id,minutes:type==='feed'?10000:20000,order:index,volume:type==='feed'?1:20,lot:'teaching-quercetin',label:'浏览器显式教师'+(type==='feed'?'投料':'取样')+'任务'}
  await api.evaluate('JSON.stringify((()=>{const f=document.querySelector("[data-plan-form]"),v='+JSON.stringify(values)+';for(const [name,value]of Object.entries(v))f.elements.namedItem(name).value=String(value);return true})())')
  await api.click('[data-plan-form] button[type="submit"]')
 }
 let order=1
 for(const gid of gids){
  const c=state.containers.find(c=>c.runId===run.id&&c.groupId===gid&&!state.parallelSources.some(p=>p.containerId===c.id))
  if(run.routeMode.startsWith('R3_')||run.routeMode==='R1_fed_batch')await add('feed',c,order++)
  await add('sample',c,order++)
 }
 await api.click('[data-plan-save="confirmed"]')
 const latest=(await api.snapshot()).operationHistory.findLast(o=>o.action.runId===run.id&&o.action.type==='timeline.plan')
 assert.equal(latest?.action.payload.teachingPlan?.status,'confirmed')
 await api.close()
}
