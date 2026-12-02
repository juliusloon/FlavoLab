import test from 'node:test'
import assert from 'node:assert/strict'
import {buildInspectionSnapshot,advanceProcedure} from '../src/student/inspect.ts'
import {physical,instruction,dispatchPhysical} from '../src/student/direct.ts'
import {deacetylationInstructions} from '../src/student/deacetylation.ts'
const start=()=>buildInspectionSnapshot('chem-synthesis',7,{planId:'scheme-2002'})
test('separate sugar deacetylation precedes hydrogenolysis and does not invent a pH or reaction duration',()=>{
 const ready=advanceProcedure(start(),s=>instruction(s).source==='a-map-deprotect'),p=physical(ready)
 for(const key of ['prepared','cold','endpoint','neutral','poured','filtered','evaporator-loaded','concentrated','ready'])assert(p.processed['deac:'+key],key)
 assert.equal(p.fields['deac:stirring'],0)
 assert.equal(p.clock,0)
 assert(!Object.keys(p.fields).some(k=>/pH|pressure|deac:duration/i.test(k)))
 assert(deacetylationInstructions.some(w=>w.detail.includes('独立教学')))
 assert(!deacetylationInstructions.some(w=>/TEMPO|苄基化/.test(w.text)))
})
test('the methoxide aliquot cannot be added outside the cold receiving vessel',()=>{
 const s=advanceProcedure(start(),s=>instruction(s).source==='chem:feed:naome'&&instruction(s).kind==='hold'),p=physical(s),cursor=p.cursor
 p.locations['chem:flask']='chem:flask-rest'
 assert.equal(dispatchPhysical(s,instruction(s)),false);assert.equal(p.cursor,cursor);assert.equal(p.busyUntil,0)
 assert(!p.processed['feed:chem:feed:naome'])
})
test('a previously transferred teaching aliquot cannot be dispensed twice',()=>{
 const s=advanceProcedure(start(),s=>instruction(s).source==='chem:feed:meoh'&&instruction(s).kind==='hold'),p=physical(s),cursor=p.cursor
 p.processed['feed:chem:feed:meoh']=['prior transfer']
 assert.equal(dispatchPhysical(s,instruction(s)),false);assert.equal(p.cursor,cursor);assert.equal(p.busyUntil,0)
})
