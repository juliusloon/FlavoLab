import test from 'node:test'
import assert from 'node:assert/strict'
import {buildInspectionSnapshot,advanceProcedure} from '../src/student/inspect.ts'
import {physical,instruction,dispatchPhysical} from '../src/student/direct.ts'
import {routeById} from '../src/student/routes.ts'
const index=id=>routeById('chem-synthesis','scheme-2002').steps.findIndex(s=>s.id===id)
test('NMR uses an independent dry aliquot and conserves the teaching solvent and transfer volumes',()=>{
 const initial=buildInspectionSnapshot('chem-synthesis',index('chem-a-nmr-solid'),{planId:'scheme-2002'})
 const ready=advanceProcedure(initial,s=>instruction(s).source==='a-nmr-prepare'),p=physical(ready)
 assert(p.processed['nmr:independent-aliquot']);assert(p.processed['feed:chem:feed:nmr-solid']);assert(p.processed['nmr:wiped'])
 assert.equal(p.volumes['reagent:cd3od'],400);assert.equal(p.volumes['chem:nmr:prep'],0);assert.equal(p.volumes['nmr:tube'],600)
 assert.equal(p.volumes['vial:chem:product'],100);assert.equal(p.volumes['chem:product'],400)
 assert.equal(p.caps['nmr:tube'],false)
 for(const id of ['chem-a-nmr-solvent','chem-a-nmr-fill'])assert.equal(p.transfers.filter(t=>t.step===id).reduce((n,t)=>n+t.volume,0),600)
 p.volumes['nmr:tube']=400;const cursor=p.cursor
 assert.equal(dispatchPhysical(ready,instruction(ready)),false);assert.equal(p.cursor,cursor)
})

import {chemicalAnalysisAvailable} from '../src/student/chemicalAnalysisPreparation.ts';
test('the future MS vial is not issued into the wet filtrate receiver before final purification',()=>{
 const saved=buildInspectionSnapshot('chem-synthesis',7,{planId:'scheme-2002'}),p=physical(saved);
 delete p.processed['column:chem-a-9:ready'];assert.equal(chemicalAnalysisAvailable(saved),false);
 p.processed['column:chem-a-9:ready']=['same-group purification complete'];assert.equal(chemicalAnalysisAvailable(saved),true);
});
