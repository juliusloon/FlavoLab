import test from 'node:test'
import assert from 'node:assert/strict'
import rules from '../src/config/literature_rules.json' with {type:'json'}
import { getSopDefinition } from '../src/lab/sopDefinitions.ts'
import { getLiteratureReference, renderLiteratureReference } from '../src/ui/literatureReference.ts'
import { stateLabel, valueReason, issueText, manualText, substanceLabel } from '../src/ui/language.ts'

const row=(mode,id)=>getLiteratureReference(mode).rows.find(r=>r.id===id)?.value
test('reference conditions distinguish R1 standard, fed-batch and temperature optimization',()=>{
  assert.equal(row('R1_standard','temperature'),rules.R1_Pei2019.profiles.standard.temperature+' °C')
  assert.equal(row('R1_standard','volume'),'100 μL')
  assert.equal(row('R1_fed_batch','volume'),'1000 μL')
  assert.match(row('R1_fed_batch','dmso'),/^8 /)
  assert.match(row('R1_standard','dmso'),/^10 /)
  assert.ok(getLiteratureReference('R1_standard').notes.some(n=>n.includes('40 °C')))
  assert.match(row('R1_fed_batch','feed'),/30 min/)
})
test('R2 source conflict stays explicit instead of becoming an invented hard threshold',()=>{
  assert.equal(rules.R2_Zhang2015.max_dmso_percent,null)
  assert.equal(row('R2_hydrolysis','dmso'),'5 % / 0.5 %')
  const reference=getLiteratureReference('R2_hydrolysis')
  assert.ok(reference.notes.some(n=>n.includes('原文存在不一致')))
  assert.match(row('R2_hydrolysis','quench'),/100 °C，30 min/)
})
test('R3 shake flask never inherits fermenter pH and missing conditions stay missing',()=>{
  assert.equal(getSopDefinition('R3_shake_flask').ph,null)
  assert.equal(row('R3_shake_flask','ph'),'—（文献未明确）')
  assert.equal(row('R3_fermenter','ph'),'7')
  assert.equal(row('R3_fermenter','volume'),'700 mL')
  assert.equal(row('R3_fermenter','feed'),'24 h、48 h')
  assert.ok(getLiteratureReference('R3_shake_flask').notes.some(n=>n.includes('不沿用')))
})
test('all routes expose an accessible reference heading and safe source link',()=>{
  for(const mode of ['R1_standard','R1_fed_batch','R2_hydrolysis','R3_shake_flask','R3_fermenter']){
    const html=renderLiteratureReference(mode)
    assert.match(html,/id="literature-reference"/)
    assert.match(html,/aria-labelledby="literature-reference-title"/)
    assert.match(html,/rel="noopener noreferrer"/)
    assert.match(html,/https:\/\/doi.org\//)
    assert.match(html,new RegExp('data-route-mode="'+mode+'"'))
    assert.ok(!/undefined|NaN|Infinity/.test(html))
  }
})
test('display translations preserve machine state and original quality issue',()=>{
  const issue={ruleId:'revision.conflict',severity:'block',message:'revision conflict; payload invalid'}
  const before=structuredClone(issue)
  assert.equal(issueText(issue),'实验记录已更新，请重新预览后再操作。')
  assert.deepEqual(issue,before)
  assert.equal(stateLabel('waiting_action'),'等待操作')
  assert.equal(stateLabel('teaching_fixture'),'教学示例数据')
  assert.equal(substanceLabel('phosphate'),'磷酸盐')
  assert.equal(substanceLabel('rutin'),'芦丁')
  const source={value:null,reasonCodes:['analysis.dependency_changed']}
  assert.match(valueReason(source),/重新计算/)
  assert.equal(source.value,null)
  assert.ok(!valueReason({reasonCodes:['unknown_internal.code']}).includes('unknown_internal'))
})
test('legacy explanatory text is readable without raw backend terms',()=>{
  const text=manualText('Store：payload缺失，revision变化，结果stale，数值为null；样品生命周期，原子取样，程序校验。')
  assert.ok(!/Store|payload|revision|stale|null|生命周期|原子|程序校验/.test(text))
  assert.match(text,/未确定/)
  assert.match(text,/实验条件核验/)
})
