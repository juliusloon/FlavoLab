import test from 'node:test'
import assert from 'node:assert/strict'
import {createRouteSession} from '../src/student/session.ts'
import {physical,instruction,dispatchPhysical} from '../src/student/direct.ts'
import {consumables,cleanTipsUsed,wasteTipsStored,wasteTipSeat,wasteTipCapacity,tipLength,tipRadius} from '../src/student/consumables.ts'

const ready=()=>{const s=createRouteSession('R1');s.started=true;const p=physical(s);p.toolReady=true;p.adjusted=true;return {s,p,c:consumables(p)}}
test('an exhausted clean tray requires an explicit recorded replacement; counters survive a step change',()=>{
 const {s,p,c}=ready();c.tipsIssued=24
 assert.equal(instruction(s).source,'tips-restock')
 assert.equal(dispatchPhysical(s,{kind:'drop',source:'tool:P20',target:'tipbox'}),false)
 assert.equal(cleanTipsUsed(c),24)
 assert(dispatchPhysical(s,instruction(s)));assert.equal(c.cleanTray,1);assert.equal(c.tipsIssued,24)
 assert.equal(instruction(s).target,'tipbox');assert(dispatchPhysical(s,instruction(s)))
 assert.equal(c.tipsIssued,25);assert.equal(cleanTipsUsed(c),1)
 s.stepIndex=1;physical(s);assert.equal(consumables(p).tipsIssued,25)
 assert(s.log.some(e=>e.text.includes('耗材交接')))
})
test('a full waste bin cannot accept another tip until its contents are explicitly sealed and replaced',()=>{
 const {s,p,c}=ready();c.tipsIssued=wasteTipCapacity+1;c.tipsDiscarded=wasteTipCapacity;s.tipAttached=true;s.cycleDispensed=true;s.repetition=1
 assert.equal(instruction(s).source,'waste-replace')
 const liquid=structuredClone(p.volumes)
 assert(dispatchPhysical(s,instruction(s)));assert.equal(c.wasteBin,1);assert.equal(c.tipsDiscarded,wasteTipCapacity)
 assert.equal(wasteTipsStored(c),0);assert.equal(instruction(s).target,'waste')
 assert(dispatchPhysical(s,instruction(s)));assert.equal(c.tipsDiscarded,wasteTipCapacity+1);assert.equal(wasteTipsStored(c),1)
 assert.deepEqual(p.volumes,liquid)
})
test('all retained shells fit the hollow bin and clear one another in every layer',()=>{
 const seats=Array.from({length:wasteTipCapacity},(_,i)=>wasteTipSeat(i))
 for(const [i,[x,y,z]] of seats.entries()){
  assert(Math.abs(x)+tipLength/2<.070-.004);assert(Math.abs(z)+tipRadius<.065-.004)
  assert(y-tipRadius>=.004-1e-10);assert(y+tipRadius<=.100)
  for(const [j,[a,b,c]] of seats.entries())if(i<j)assert(Math.abs(x-a)>=tipLength||Math.abs(z-c)>=2*tipRadius||Math.abs(y-b)>=2*tipRadius)
 }
 assert.throws(()=>wasteTipSeat(wasteTipCapacity))
})
