
import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import {tasks} from '../src/student/courseCatalog.ts'
import {teachingFor} from '../src/student/courseTeaching.ts'

test('every exploration task has its own chemical purpose, operation and result guidance with available structures',()=>{
 for(const task of tasks.filter(task=>task.mode==='explore')){
  const note=teachingFor(task.id)
  for(const field of ['purpose','change','same','operation','result','prompt'])assert.ok(note[field],task.id+' '+field)
  for(const structure of note.structures)assert.ok(fs.existsSync(new URL('../public/molecules/'+structure+'.svg',import.meta.url)),task.id+' '+structure)
 }
 assert.ok(teachingFor('r3-zhang-ph').structures.includes('pnprha'))
 assert.ok(!teachingFor('r3-zhang-ph').structures.includes('rutin'))
 assert.ok(teachingFor('r3-time').operation.includes('一支主反应容器'))
})
test('acid comparison explains the actual selected variables rather than assuming a single factor',()=>{
 const source=fs.readFileSync(new URL('../public/course.js',import.meta.url),'utf8')
 const start=source.indexOf('function comparisonNote'),end=source.indexOf('function read(',start)
 const comparisonNote=vm.runInNewContext(source.slice(start,end)+';comparisonNote')
 const task={id:'r1-b-acids'}
 assert.match(comparisonNote(task,[{label:'0.25% 硫酸'},{label:'0.5% 硫酸'}]),/同一种酸/)
 assert.match(comparisonNote(task,[{label:'1% 硫酸'},{label:'1% 盐酸'}]),/标称浓度相同/)
 assert.match(comparisonNote(task,[{label:'0.5% 硫酸'},{label:'2.5% 磷酸'}]),/同时改变/)
})
