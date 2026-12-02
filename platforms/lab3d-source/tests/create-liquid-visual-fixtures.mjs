// Test-only exporter. All balances and samples below are earned through the existing
// Store/in-scene commands; the student app still restores into its ONE existing Store.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {createLabStore} from '../src/lab/store.ts'
import {createTeachingReagentLots} from '../src/lab/reagents.ts'
import {getSopProgress} from '../src/lab/sop.ts'
import {getAdditionGuide} from '../src/teaching/additionGuide.ts'
import {createInSceneSession} from '../src/interaction/inSceneSession.ts'
import {primaryContainer} from '../src/interaction/presets.ts'
import {serializeLabState,restoreLabState} from '../src/lab/persistence.ts'
import {confirmTeachingPlan} from './teachingFlowFixture.mjs'
let sequence=0
const fixtures=[]
function setup(mode){
 const store=createLabStore({reagentLots:createTeachingReagentLots()}),run=store.createRun(mode,'teaching_fixture')
 const context={runId:run.id,groupId:run.groupIds[0]},ui={selected:'reaction',sample:null}
 const send=(type,payload)=>{const r=store.dispatch({id:'visual-regression-'+ ++sequence,type,runId:run.id,expectedRevision:store.getSnapshot().runs.find(r=>r.id===run.id).revision,payload});assert.equal(r.accepted,true,type+': '+JSON.stringify(r.issues));return r}
 send('sop.enroll',{version:1});send('run.transition',{nextPhase:'assembling'});send('interaction.enroll',{version:1})
 const session=createInSceneSession({store,getContext:()=>context,getSelectedEntity:()=>ui.selected,getSelectedSampleId:()=>ui.sample,selectEntity:id=>{ui.selected=id},selectSample:id=>{ui.sample=id},onOutcome(){},onChange(){}})
 const perform=intent=>{const r=session.perform(intent);assert.equal(r.accepted,true,JSON.stringify(intent)+': '+r.message)}
 const command=command=>perform({kind:'command',command})
 const container=()=>primaryContainer(store.getSnapshot(),context)
 function dose(lotId,volume){
  ui.selected='reagent:'+lotId
  if(mode.startsWith('R1_')&&store.getSnapshot().reagentLots.find(l=>l.id===lotId).activities.length&&!session.getView().retrievedLotIds.includes(lotId))command('retrieve')
  perform({kind:'tip',command:'attach'});perform({kind:'volume',value:volume});command('aspirate');command('dispense')
 }
 function nextDose(){
  const s=store.getSnapshot(),progress=getSopProgress(s,context)
  if(mode==='R2_hydrolysis'&&progress.current?.id==='substrates'&&!s.operationHistory.some(o=>o.result.accepted&&o.action.type==='sop.dmso'&&o.action.payload.groupId===context.groupId))send('sop.dmso',{groupId:context.groupId,percent:5,basis:'显式视觉回归教师方案；不是新文献结论。'})
  const id=getSopProgress(store.getSnapshot(),context).recommendedLotIds[0];assert.ok(id,'No legal next reagent')
  const guide=getAdditionGuide(store.getSnapshot(),context,'reagent:'+id,null)
  assert.ok(guide.suggestedVolumeUl>0,JSON.stringify(guide))
  dose(id,guide.suggestedVolumeUl)
 }
 function prepare(){
  for(let i=0;container().nominalVolumeUl.value<container().targetVolumeUl;i++){assert.ok(i<100);nextDose()}
  command('mix');command('place');command('reference');command('commit')
 }
 function start(){
  for(const gid of run.groupIds){context.groupId=gid;if(!store.getSnapshot().groups.find(g=>g.id===gid).preparation.conditionsConfigured)prepare()}
  context.groupId=run.groupIds[0];confirmTeachingPlan(store,run.id,{sampleTimeMs:36000000})
  command('audit');command('start')
 }
 function save(label,ledger=container(),entityId='reaction',meaning='教学回归：现有命令产生的名义体积，不代表观测数据'){
  const snapshot=store.getSnapshot(),document=serializeLabState(snapshot,context),restored=restoreLabState(document)
  assert.equal(restored.accepted,true,JSON.stringify(restored.issues))
  fixtures.push({label,routeMode:mode,containerId:ledger.id,entityId,expectedVolume:ledger.nominalVolumeUl.value,capacityUl:ledger.capacityUl,meaning,document})
 }
 return{store,run,context,send,container,dose,nextDose,prepare,start,save}
}
// R1: the checkpoints are actual legal intermediate states of the same complete group.
const r1=setup('R1_standard');r1.save('r1-000ul')
r1.dose('sop-R1_standard-buffer',10);r1.save('r1-010ul')
while(r1.container().nominalVolumeUl.value<50)r1.nextDose()
assert.equal(r1.container().nominalVolumeUl.value,50);r1.save('r1-050ul')
while(r1.container().nominalVolumeUl.value<100)r1.nextDose()
assert.equal(r1.container().nominalVolumeUl.value,100);r1.save('r1-100ul')
r1.start();r1.save('r1-running-100ul')
r1.send('sample.quickCollect',{sourceContainerId:r1.container().id,volumeUl:100})
let sample=r1.store.getSnapshot().samples.findLast(s=>s.collectedAtMs!==null)
r1.save('r1-after-sample-000ul')
const methanol=r1.store.getSnapshot().reagentLots.find(l=>l.sourceKind==='teaching_fixture'&&l.solvents.some(s=>s.solventId==='methanol'&&s.volumeFraction===1))
r1.send('sample.startQuench',{sampleId:sample.id,protocolId:'r1_standard_methanol',methanolLotId:methanol.id,methanolVolumeUl:400})
r1.send('sample.completeQuench',{sampleId:sample.id})
let ledger=r1.store.getSnapshot().sampleLedgers.find(l=>l.id===sample.ledgerId)
assert.equal(ledger.nominalVolumeUl.value,500)
r1.save('sample-terminated-500ul',ledger,'sample:'+sample.id,'合法R1终止：100 μL样品加400 μL甲醇；名义5倍体积稀释，不是实测浓度。')
r1.context.groupId=r1.run.groupIds[1]
r1.send('sample.quickCollect',{sourceContainerId:r1.container().id,volumeUl:100})
sample=r1.store.getSnapshot().samples.findLast(s=>s.collectedAtMs!==null)
r1.send('sample.startQuench',{sampleId:sample.id,protocolId:'r1_standard_methanol',methanolLotId:null,methanolVolumeUl:null})
ledger=r1.store.getSnapshot().sampleLedgers.find(l=>l.id===sample.ledgerId)
assert.equal(ledger.nominalVolumeUl.value,null)
r1.save('sample-volume-unknown',ledger,'sample:'+sample.id,'终止所加甲醇参数未提供，总体积未知；不得假定为0或100 μL。')
// R2 adds real serial samples. The 0 μL tube is an exhausted parent after a legal split.
const r2=setup('R2_hydrolysis');r2.save('r2-000ul')
r2.dose('sop-R2_hydrolysis-buffer',10);r2.save('r2-010ul')
for(let i=0;i<4;i++)r2.dose('sop-R2_hydrolysis-buffer',10)
r2.save('r2-050ul');r2.dose('sop-R2_hydrolysis-buffer',50);r2.save('r2-100ul')
r2.prepare();r2.save('r2-working-10000ul');r2.start()
for(const volume of[10,50,100]){
 r2.send('sample.quickCollect',{sourceContainerId:r2.container().id,volumeUl:volume})
 sample=r2.store.getSnapshot().samples.findLast(s=>s.collectedAtMs!==null)
 ledger=r2.store.getSnapshot().sampleLedgers.find(l=>l.id===sample.ledgerId)
 r2.save('sample-'+String(volume).padStart(3,'0')+'ul',ledger,'sample:'+sample.id,'实际取样记录；样品容量500 μL，按独立样品编号展示。')
}
r2.send('sample.split',{sampleId:sample.id,volumeUl:100})
ledger=r2.store.getSnapshot().sampleLedgers.find(l=>l.id===sample.ledgerId)
assert.equal(ledger.nominalVolumeUl.value,0)
r2.save('sample-000ul',ledger,'sample:'+sample.id,'样品全部分至子管后，父管真实为空；不是用未知体积替代0。')
// Unknown literature culture volumes stay separate: these are explicitly existing teaching plans.
for(const mode of['R3_shake_flask','R3_fermenter']){
 const f=setup(mode),prefix=mode==='R3_shake_flask'?'flask':'fermenter'
 f.save(prefix+'-000ul')
 f.dose('sop-'+mode+'-medium',10);f.save(prefix+'-010ul')
 for(let i=0;i<4;i++)f.dose('sop-'+mode+'-medium',10)
 f.save(prefix+'-050ul');f.dose('sop-'+mode+'-medium',50);f.save(prefix+'-100ul')
 while(f.container().nominalVolumeUl.value<f.container().targetVolumeUl)f.nextDose()
 f.save(prefix+'-working-'+f.container().targetVolumeUl+'ul')
}
const fed=setup('R1_fed_batch');while(fed.container().nominalVolumeUl.value<fed.container().targetVolumeUl)fed.nextDose();fed.save('r1-fed-working-1000ul')
await mkdir('node_modules/.cache',{recursive:true})
await writeFile('node_modules/.cache/liquid-visual-fixtures.json',JSON.stringify({source:'teaching_fixture',notes:'No manual balance edits, synthetic chromatograms or changed business guards. Restore pauses clocks.',fixtures}))
console.log(JSON.stringify({fixtures:fixtures.map(f=>({label:f.label,volume:f.expectedVolume,capacity:f.capacityUl})),count:fixtures.length}))
