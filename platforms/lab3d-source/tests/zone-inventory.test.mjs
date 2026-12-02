import test from 'node:test';
import assert from 'node:assert/strict';
import {zoneInventory} from '../src/student/zoneInventory.ts';
test('every supplied stock remains individually reachable without introducing recipe quantities',()=>{
 const stocks=[{id:'reagent:buffer',label:'缓冲液'},{id:'reagent:enzyme',label:'AtUGT78D2 酶液'}];
 for(const route of ['chem-synthesis','chem-acid','R1','R2','R3']){
  const zones=zoneInventory(route,stocks,['P200']);
  for(const stock of stocks)assert(zones.prep.some(e=>e.id===stock.id&&e.title===stock.label&&e.kind==='reagent'));
  for(const items of Object.values(zones)){assert.equal(new Set(items.map(e=>e.id)).size,items.length);for(const entry of items)for(const key of ['purpose','use','tip'])assert(entry[key].length>5);}
  assert.equal(zones.prep.find(e=>e.id==='tool:P200').used,true);assert.equal(zones.prep.find(e=>e.id==='tool:P10').used,false);
 }
});
test('chemical synthesis includes stage-specific processing and independent structure analysis',()=>{
 const z=zoneInventory('chem-synthesis',[]);
 for(const id of ['chem:heater','h2-manifold','deac-bath'])assert(z.reaction.some(e=>e.id===id));
 for(const id of ['nmr','nmr:tube','lcms','chem:separation','column','pd-filter','sample-vial'])assert(z.analysis.some(e=>e.id===id));
 assert.equal(z.analysis.find(e=>e.id==='hplc').used,false);assert(z.analysis.find(e=>e.id==='lcms').tip.includes('不能确定'));
});
test('hydrolysis and whole-cell inventories keep route-specific equipment and standards separate',()=>{
 const acid=zoneInventory('chem-acid',[]),enzyme=zoneInventory('R2',[]),whole=zoneInventory('R3',[]);
 for(const id of ['standard:rutin','standard:quercetin'])assert(acid.analysis.some(e=>e.id===id));
 assert(enzyme.reaction.some(e=>e.id==='quench'));assert(enzyme.analysis.some(e=>e.id==='dryer'));
 for(const id of ['balance','boat','spatula','solid:quercetin'])assert(whole.prep.some(e=>e.id===id));
 assert(whole.analysis.some(e=>e.id==='niu:quercetin-standard'));assert(!enzyme.analysis.some(e=>e.id==='pd-filter'));
});
