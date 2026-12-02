// Adapted from the owner supplied V5.3 checks; TASK-064.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {LAB_TEACHING as T} from '../portal/legacy/student/bench/teaching.js';
test('按终体积换算物质的量、DMSO总量与总酶活，不把浓度当移液体积',()=>{
 assert.match(T.quantity('R1','quercetin',1.25),/0.125 μmol/);
 assert.match(T.quantity('R1','dmso10',10),/10 μL/);
 assert.match(T.quantity('R1','ugt',70),/7 mU/);
 assert.match(T.quantity('R2','rutin',20),/200 μmol/);
 assert.match(T.quantity('R2','dmso5',5),/500 μL/);
 assert.match(T.quantity('R2','rham',1.2),/12 U.*200 μL/);
 assert.doesNotMatch(T.quantity('R2','rham',2.4),/200 μL/);
});
test('未知复溶体积与摇瓶体积不会生成虚构的移液量或总投料量',()=>{
 assert.match(T.quantity('R2','resolvent',null),/文献未说明/);
 assert.match(T.quantity('R3','qfeed',10),/每mL.*10 mg.*随装液体积/);
 assert.match(T.quantity('R2','resolvent',500),/自定练习量/);
});
