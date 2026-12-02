import {chromium} from 'playwright';import assert from 'node:assert/strict';import fs from 'node:fs';
import {createRouteSession,currentStep} from '../src/student/session.ts';import {instruction,dispatchPhysical,tickPhysical} from '../src/student/direct.ts';
const out='handoff/evidence/refinement-v8';fs.mkdirSync(out,{recursive:true});const base=process.env.LAB_URL||'http://127.0.0.1:5176/';
function fixture(route,stop){const s=createRouteSession(route);for(let n=0;n<1500;n++){const step=currentStep(s),w=instruction(s);if(stop(s,step,w))return s;if(w.kind==='adjust'){s.volumeText=String(step.expectedUl/(['P5','P10'].includes(step.tool)?1000:1));assert.ok(dispatchPhysical(s,{kind:'tap',source:w.source},1000))}else assert.ok(dispatchPhysical(s,{kind:w.kind,source:w.source,target:w.target},1000));tickPhysical(s,10000)}throw Error('fixture stalled')}
const browser=await chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
const settle=async p=>{await p.waitForFunction(()=>{const d=window.studentLabDebug?.getSceneDiagnostics();return d&&!d.moving&&!d.animating},null,{timeout:90000});await p.waitForTimeout(200)};
const snap=p=>p.evaluate(()=>window.studentLabDebug.getSnapshot());const diag=p=>p.evaluate(()=>window.studentLabDebug.getSceneDiagnostics());
async function open(s,width=1440){const p=await browser.newPage({viewport:{width,height:900}});p.on('pageerror',e=>{throw e});if(s)await p.addInitScript(data=>localStorage.setItem('flavoglycolab.immersive.v4',data),JSON.stringify({active:s.routeId,sessions:{[s.routeId]:s}}));await p.goto(base,{waitUntil:'networkidle'});await settle(p);return p}
try{
 for(const width of [1440,768,390]){
  const s=fixture('R2',(_,step)=>step.id==='r2-tlc'),p=await open(s,width);const before=await snap(p);
  assert.ok(await p.locator('.guide-details').isHidden());assert.ok(await p.locator('[data-playback="skip"]').isVisible());assert.ok(await p.locator('[data-restart]').isVisible());
  assert.equal(await p.evaluate(()=>document.querySelector('#lab-canvas').getBoundingClientRect().width),width);
  for(const id of ['tlc:labels','tlc:spot','tlc:develop','tlc:visualize','tlc:compare']){
   assert.ok(await p.locator('#operation-panel').innerText().then(t=>t.includes('原理示意，非实测结果')));
   const button=p.locator('[data-panel-action="'+id+'"]');assert.ok(await button.isVisible());await button.click();await settle(p);
   if(id==='tlc:visualize')await p.screenshot({path:out+'/tlc-'+width+'.png'});
  }
  const after=await snap(p);assert.equal(after.stepIndex,19);assert.deepEqual(after.physical.volumes,before.physical.volumes);assert.deepEqual(after.physical.loaded,[]);
  assert.equal((await diag(p)).parts.some(x=>x.id==='tlc:capillary'||x.id==='tlc:plate'),false);await p.waitForTimeout(700);assert.equal((await snap(p)).stepIndex,19);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await p.close();console.log('PASS TLC button sequence / conserved samples / full-screen HUD',width);
 }
 const legacy=fixture('R2',(_,step)=>step.id==='r2-hplc');delete legacy.workflowVersion;legacy.stepIndex=19;legacy.physical.key='r2-tlc:0';legacy.physical.cursor=2;legacy.physical.loaded=['vial:sample:R2-0min'];const p=await open(legacy);for(const id of ['tlc:labels','tlc:spot','tlc:develop','tlc:visualize','tlc:compare']){await p.locator('[data-panel-action="'+id+'"]').click();await settle(p)}assert.equal((await snap(p)).stepIndex,20);assert.deepEqual((await snap(p)).physical.loaded,['vial:sample:R2-0min']);await p.close();console.log('PASS legacy filtered/loaded TLC save migration');
 const q=await open(fixture('R3',(_,step)=>step.id==='r3-culture'));const d=await diag(q),button=d.parts.find(x=>x.id==='equipment:start'),equipment=d.parts.find(x=>x.id==='equipment');
 assert.ok(Math.abs(button.world[0]-equipment.world[0])<.24);assert.ok(button.world[1]>equipment.world[1]&&button.world[1]<equipment.world[1]+.07);assert.ok(Math.abs(button.world[2]-equipment.world[2]-.210)<.005);assert.ok(d.contactVisibility.find(x=>x.id==='equipment:start').clear);
 await q.screenshot({path:out+'/r3-control-panel.png'});await q.close();console.log('PASS R3 controls attached to case / visible contact');
 const g=await open();await g.locator('[data-record]').click();await g.keyboard.press('Escape');await settle(g);await g.locator('[data-guide-details]').click();assert.ok(await g.locator('.guide-details').isVisible());const tool=(await diag(g)).parts.find(x=>x.id==='tool:P20');await g.mouse.move(tool.x+9,tool.y);await g.mouse.down();await g.mouse.up();await settle(g);assert.equal((await snap(g)).physical.toolReady,true,'small offset failed to pick tool');assert.ok(await g.locator('.guide-details').isHidden());await g.screenshot({path:out+'/compact-guide.png'});await g.close();console.log('PASS tolerant pickup / auto-collapsing details');
}finally{await browser.close()}
