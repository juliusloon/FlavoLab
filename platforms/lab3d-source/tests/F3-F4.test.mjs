import {boundsInsideCamera} from '../src/scene/cameraBounds.ts'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import {volumeControlModel,resolveVolumeInput,stepVolume} from '../src/interaction/volumeControl.ts'
import {renderVolumeInput} from '../src/ui/volumeInput.ts'
import {visualFill} from '../src/scene/visualFill.ts'
import {fitOperationCamera,projectedOccupancy} from '../src/scene/operationFraming.ts'
import {frontalStepDirection} from '../src/scene/orbitPolicy.ts'
import {createLabModels} from '../src/scene/labModels.ts'
const make=extra=>volumeControlModel({value:null,presets:[{volumeUl:5,enabled:true},{volumeUl:10,enabled:false,reason:'当前档位不可用'},{volumeUl:20,enabled:true},{volumeUl:50,enabled:true}],remaining:25,pending:false,enabled:true,suggested:20,...extra})
test('F3 numeric limits come from enabled presets and remaining plan; forbidden exact values do not snap past guards',()=>{
 const m=make();assert.deepEqual(m.values,[5,20]);assert.equal(m.min,5);assert.equal(m.max,20)
 assert.equal(resolveVolumeInput(m,'10').accepted,false);assert.equal(resolveVolumeInput(m,'50').accepted,false)
 assert.equal(resolveVolumeInput(m,'14').value,20);assert.equal(resolveVolumeInput(m,'7').value,5)
 for(const invalid of ['','-1','0','Infinity','NaN','100'])assert.equal(resolveVolumeInput(m,invalid).accepted,false)
})
test('F3 pending disables input, stepper and suggestion without discarding current aspiration amount',()=>{
 const m=make({pending:true,value:10});assert.equal(m.disabled,true);assert.equal(m.value,10);assert.equal(stepVolume(m,1),null)
 assert.equal(resolveVolumeInput(m,'5').accepted,false)
 const html=renderVolumeInput(m,'task','run|group|lot');assert.match(html,/<input[^>]*value="10"[^>]* disabled/);assert.match(html,/先排液或弃液/);assert.doesNotMatch(html,/undefined|NaN|Infinity/)
})
test('F3 both apparatus and task use identical range, value, units and legal step rules; rendering is read only',()=>{
 const m=make({value:5}),before=structuredClone(m)
 assert.equal(stepVolume(m,1),20);assert.equal(stepVolume({...m,value:20},-1),5)
 for(const where of ['task','scene']){const html=renderVolumeInput(m,where,'<lot>');assert.match(html,/min="5" max="20"/);assert.match(html,/type="number"/);assert.match(html,/value="5"/);assert.match(html,/填入建议值 20 μL/);assert.doesNotMatch(html,/<lot>/)}
 assert.deepEqual(m,before)
})
test('F3 un-enrolled and no legal choices remain disabled with readable explanations',()=>{
 for(const m of [make({enabled:false}),make({remaining:0})]){assert.equal(m.disabled,true);assert.equal(m.min,null);assert.equal(resolveVolumeInput(m,'5').accepted,false)}
})
function ledger(volume=100){return{capacityUl:200,nominalVolumeUl:{status:volume===null?'missing':'known',value:volume},transfers:[{id:'accepted1',direction:'input',volumeUl:10},{id:'accepted2',direction:'input',volumeUl:40}]}}
test('F4 known current volume wins over cumulative inputs and empty containers remain empty',()=>{
 assert.equal(visualFill(ledger(100),'assembling'),.5)
 assert.equal(visualFill(ledger(0),'assembling'),0)
 assert.equal(visualFill({...ledger(null),transfers:[]},'assembling'),null)
 assert.equal(visualFill(undefined,'draft'),null)
})
test('F4 unknown current volume stays unknown despite earlier accepted inputs, without writing facts',()=>{
 const l=ledger(null),before=structuredClone(l)
 assert.equal(visualFill(l,'assembling'),null)
 l.transfers.push({id:'accepted3',direction:'input',volumeUl:10})
 assert.equal(visualFill(l,'configuring'),null);l.transfers.pop();assert.deepEqual(l,before)
 assert.equal(visualFill({...l,capacityUl:20},'assembling'),null)
})
test('F4 never uses historical inputs as post-sampling, reaction or processing balances',()=>{
 const l=ledger(null);assert.equal(visualFill(l,'running'),null)
 l.transfers.push({id:'sample',direction:'output',volumeUl:20});assert.equal(visualFill(l,'assembling'),null)
 l.nominalVolumeUl={status:'known',value:80};assert.equal(visualFill(l,'running'),.4)
 for(const invalid of [NaN,Infinity,-1])assert.equal(visualFill({...ledger(null),transfers:[{direction:'input',volumeUl:invalid}]},'assembling'),null)
})
test('F2 all route combinations fit with safe frontal occupancy on desktop and narrow screens',()=>{
 const scene=new T.Scene(),models=createLabModels(scene)
 for(const mode of ['R1_standard','R2_hydrolysis','R3_shake_flask','R3_fermenter']){
  models.layout.applyMode(mode)
  for(const aspect of [1.6,.5]){
   const objects=['reaction',mode==='R3_fermenter'?'equipment':'pipette',...(mode==='R3_fermenter'?[]:['tip-box'])].map(id=>models.layout.object(mode,id))
   const camera=new T.PerspectiveCamera(45,aspect,.025,100),fit=fitOperationCamera(camera,objects,frontalStepDirection()),p=projectedOccupancy(camera,fit.box)
   assert.ok(boundsInsideCamera(camera,fit.box));assert.ok(Math.max(p.width,p.height)<=.88);assert.ok(fit.distance>=Math.max(.18,fit.box.getSize(new T.Vector3()).length()*1.6))
   assert.ok(Math.abs(camera.position.x-fit.target.x)<1e-8)
  }
 }
 models.dispose()
})

test('F3 sampling reuses only confirmed teaching choices, bounds by current source, and is read only',async()=>{
 const {samplingVolumeModel}=await import('../src/ui/sampleVolumeControls.ts')
 const s={runs:[{id:'run',phase:'running',dataKind:'teaching_fixture'}],containers:[{id:'c',runId:'run',groupId:'g',nominalVolumeUl:{status:'known',value:30}}],parallelSources:[]},ctx={runId:'run',groupId:'g'},before=structuredClone(s)
 const m=samplingVolumeModel(s,ctx,null);assert.deepEqual(m.values,[10,20]);assert.equal(resolveVolumeInput(m,'100').accepted,false);assert.equal(resolveVolumeInput(m,'18').value,20);assert.deepEqual(s,before)
 s.containers[0].nominalVolumeUl.value=null;assert.equal(samplingVolumeModel(s,ctx,null).disabled,true)
})
test('F4 first accepted liquid rises from empty without fabricating a starting volume',async()=>{
 const {createPracticalScene}=await import('../src/interaction/practicalScene.ts')
 const scene=new T.Scene(),models=createLabModels(scene),camera=new T.PerspectiveCamera(45,1.6,.025,100)
 const p=createPracticalScene({scene,camera,staticTargets:models.staticTargets,liquids:models.liquids,assets:models.assets,devices:models.devices,enzymeRack:models.enzymeRack})
 const view={contextKey:'run|g',mode:'R1_standard',bottles:[],liquidFraction:0}
 p.sync(view);const liquid=models.assemblies.r1.tube.group.getObjectByName('practical_liquid');assert.equal(liquid.visible,false)
 p.sync({...view,liquidFraction:.1});assert.equal(liquid.visible,false)
 p.update(.1);assert.equal(liquid.visible,true);assert.ok(liquid.userData.displayFraction>0&&liquid.userData.displayFraction<.1)
 for(let i=0;i<8;i++)p.update(.1);assert.ok(Math.abs(liquid.userData.displayFraction-.1)<1e-9)
 p.dispose();models.dispose()
})
