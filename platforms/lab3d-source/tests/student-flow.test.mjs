import test from 'node:test'
import assert from 'node:assert/strict'
import { labRoutes, routeById } from '../src/student/routes.ts'
import { createRouteSession, currentStep, performPrimary, primaryLabel, selectTool, setVolume, assistRepetitions } from '../src/student/session.ts'
import { expectedToolMatches, parseToolVolume, parseSessionVolume, toolForVolume } from '../src/student/volume.ts'

function fillFields(session, fields) {
  for (const field of fields) session.settingText[field.key] = String(field.expected ?? field.min)
}

function completeRoute(routeId) {
  const session = createRouteSession(routeId)
  performPrimary(session)
  assert.equal(session.stepIndex, 0)
  assert.equal(session.sampleCount, 0)
  const visited = []
  let guard = 0
  while (!session.complete && guard++ < 1200) {
    const step = currentStep(session)
    if (!visited.includes(step.id)) visited.push(step.id)
    if (step.kind === 'transfer') {
      if (!session.aspirated && !session.cycleDispensed && !session.needsReset) setVolume(session, String(step.expectedUl / (['P5', 'P10'].includes(step.tool) ? 1000 : 1)))
      if (session.cycleDispensed && session.repetition === 1 && step.repetitions > 1) assistRepetitions(session)
      else performPrimary(session)
    } else if (step.kind === 'settings') {
      fillFields(session, step.fields)
      performPrimary(session)
    } else if (step.kind === 'mass') {
      session.massText = String(step.expectedG)
      performPrimary(session)
    } else if (step.kind === 'hplc' && session.hplcStage === 'settings') {
      fillFields(session, step.fields)
      performPrimary(session)
    } else performPrimary(session)
    assert.equal(session.needsReset, false, `Unexpected deviation at ${step.id}`)
  }
  assert.ok(guard < 1200, `${routeId} did not terminate`)
  assert.equal(session.complete, true)
  assert.deepEqual(visited, routeById(routeId).steps.map(step => step.id))
  assert.equal(session.sampleCount, routeById(routeId).hplc.results.length)
  assert.ok(session.log.some(entry => entry.text.includes('HPLC 运行完成')))
  assert.ok(session.log.some(entry => entry.text.includes('全流程完成')))
  return session
}

test('student micropipette inputs preserve arbitrary in-range values without preset snapping', () => {
  for (const [tool, text, expected] of [['P20', '7.3', 7.3], ['P20', '19.87', 19.87], ['P200', '45', 45], ['P200', '137.2', 137.2], ['P5', '730', 730], ['P10', '7300', 7300]]) {
    const parsed = parseToolVolume(text, tool)
    assert.equal(parsed.error, '')
    assert.equal(parsed.value, expected)
  }
  assert.ok(parseToolVolume('20.1', 'P20').error)
  assert.ok(parseToolVolume('19.9', 'P200').error)
  assert.equal(toolForVolume(20), 'P20')
  assert.equal(toolForVolume(200), 'P200')
  assert.equal(toolForVolume(5000), 'P5')
  assert.equal(toolForVolume(5001), 'P10')
})

test('a non-protocol volume is recorded but cannot complete or advance the step', () => {
  const session = createRouteSession('R1')
  performPrimary(session)
  performPrimary(session)
  performPrimary(session)
  setVolume(session, '7.3')
  performPrimary(session)
  assert.equal(session.aspirated, true)
  assert.equal(session.volumeText, '7.3')
  performPrimary(session)
  assert.equal(session.needsReset, true)
  assert.equal(session.stepIndex, 0)
  assert.ok(session.log.some(entry => entry.kind === 'warning'))
  performPrimary(session)
  assert.equal(session.needsReset, false)
  assert.equal(session.repetition, 0)
})

test('20 uL overlap accepts either real micropipette while other steps keep model-specific ranges', () => {
  const step = routeById('R1').steps.find(step => step.id === 'r1-sucrose')
  assert.equal(expectedToolMatches(step, 'P20'), true)
  assert.equal(expectedToolMatches(step, 'P200'), true)
  const buffer = routeById('R1').steps[0]
  assert.equal(expectedToolMatches(buffer, 'P200'), false)
})

test('repeat assistance cannot replace the first manually verified aliquot', () => {
  const session = createRouteSession('R3')
  performPrimary(session)
  assistRepetitions(session)
  assert.equal(session.repetition, 0)
  setVolume(session, '10')
  performPrimary(session)
  performPrimary(session)
  performPrimary(session)
  performPrimary(session)
  assert.equal(session.repetition, 1)
  assistRepetitions(session)
  assert.equal(session.repetition, 4)
  assert.equal(currentStep(session).id, 'r3-medium')
  performPrimary(session)
  assert.equal(currentStep(session).id, 'r3-medium-topup')
})

test('all three student routes reach HPLC results and final reports with complete data', () => {
  for (const route of labRoutes) {
    const session = completeRoute(route.id)
    assert.equal(session.complete, true)
    assert.ok(route.hplc.instrument && route.hplc.column && route.hplc.mobilePhase && route.hplc.gradient && route.hplc.calibration)
    for (const result of route.hplc.results) {
      assert.ok(result.productConcentrationMm===null || Number.isFinite(result.productConcentrationMm))
      assert.ok(result.conversionPercent===null || Number.isFinite(result.conversionPercent))
      assert.equal(result.peaks.length,0,'no fabricated raw peaks');assert.ok(result.evidenceLabel)
      for (const peak of result.peaks) {
        assert.ok(Number.isFinite(peak.retentionMin) && Number.isFinite(peak.area))
      }
    }
  }
})

test('R1 and R2 additions close their literature total-volume budgets', () => {
  for (const [routeId, prefix, count, total] of [['R1', 'r1-', 7, 100], ['R2', 'r2-', 5, 10000]]) {
    const route = routeById(routeId)
    const actual = route.steps.filter(step => step.id.startsWith(prefix) && step.kind === 'transfer').slice(0, count).reduce((sum, step) => sum + step.expectedUl, 0)
    assert.equal(actual, total)
  }
})

test('incorrect device settings stay editable and do not unlock the next step', () => {
  const session = createRouteSession('R1')
  performPrimary(session)
  while (currentStep(session).id !== 'r1-conditions') {
    const step = currentStep(session)
    if (step.kind === 'transfer') {
      setVolume(session, String(step.expectedUl / (['P5', 'P10'].includes(step.tool) ? 1000 : 1)))
      while (currentStep(session).id === step.id) {
        if (!session.aspirated && !session.cycleDispensed) setVolume(session, String(step.expectedUl / (['P5', 'P10'].includes(step.tool) ? 1000 : 1)))
        performPrimary(session)
      }
    } else {
      if (step.kind === 'action') performPrimary(session)
      else throw Error(`Unexpected step ${step.id}`)
    }
  }
  session.settingText.temperature = '40'
  session.settingText.ph = '7.5'
  session.settingText.duration = '30'
  performPrimary(session)
  assert.equal(currentStep(session).id, 'r1-conditions')
  assert.equal(session.settingText.temperature, '40')
  session.settingText.temperature = '35'
  performPrimary(session)
  assert.equal(currentStep(session).id, 'r1-run')
})

test('graduated pipette inputs use mL and convert exactly to internal uL', () => {
  assert.deepEqual(parseSessionVolume('1', 'P5'), { value: 1000, error: '' })
  assert.deepEqual(parseSessionVolume('7.3', 'P10'), { value: 7300, error: '' })
  assert.ok(parseSessionVolume('5.1', 'P5').error)
  assert.deepEqual(parseSessionVolume('7.3', 'P20'), { value: 7.3, error: '' })
})
