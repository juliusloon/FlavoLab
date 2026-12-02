import {test} from 'node:test'
import assert from 'node:assert/strict'
import {acidCases, synthesisPlans} from '../src/student/chemistry.ts'
import {niuStrains, peiChoices, zhangStudyOptions} from '../src/student/exploration.ts'
import {feedCases, routeById} from '../src/student/routes.ts'
import {buildInspectionSnapshot} from '../src/student/inspect.ts'
import {dispatchPhysical, instruction, physical} from '../src/student/direct.ts'

test('all selectable experimental cases can reach a valid report', () => {
  const choices = [
    ...acidCases.map(({id}) => ['chem-acid', {caseIds: [id]}]),
    ...synthesisPlans.map(({id}) => ['chem-synthesis', {planId: id}]),
    ...peiChoices.map(({id}) => ['R1', {planId: id}]),
    ...zhangStudyOptions.map(({id}) => ['R2', {planId: id}]),
    ...feedCases.map(({id}) => ['R3', {planId: id}]),
    ...niuStrains.map(({id}) => ['R3', {planId: id}]),
    ['R3', {planId: 'niu-peaks'}],
  ]
  for (const [route, options] of choices) {
    const steps = routeById(route, options.planId).steps
    const s = buildInspectionSnapshot(route, steps.length - 1, options)
    const command = instruction(s)
    assert.equal(dispatchPhysical(s, {kind: command.kind, source: command.source}), true, JSON.stringify(options))
    assert.equal(s.complete, true, JSON.stringify(options))
  }
})

test('same-source graduated transfer returns directly to the liquid with the calibrated tool', () => {
  const s = buildInspectionSnapshot('R3', 0)
  for (let i = 0; i < 10 && !s.cycleDispensed; i++) {
    const command = instruction(s)
    assert.equal(dispatchPhysical(s, {kind: command.kind, source: command.source, target: command.target}), true)
  }
  assert.equal(s.repetition, 1)
  assert.equal(physical(s).volumes.reaction, 10000)
  const command = instruction(s)
  assert.deepEqual([command.kind, command.source, command.target], ['drop', 'tool:P10', 'reagent:medium'])
  assert.equal(dispatchPhysical(s, {kind: command.kind, source: command.source, target: command.target}), true)
  assert.equal(instruction(s).source, 'tool:P10:plunger-aspirate')
  assert.equal(s.volumeText, '10')
})
