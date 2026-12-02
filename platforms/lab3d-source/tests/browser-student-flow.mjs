import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const browser = await chromium.launch({ headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })
const errors = []
page.on('pageerror', error => errors.push(error.message))
page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
page.setDefaultTimeout(8000)
const state = () => page.evaluate(() => ({ session: window.studentLabDebug.getSnapshot(), route: window.studentLabDebug.getRoute(), scene: window.studentLabDebug.getSceneDiagnostics() }))
const primary = () => page.locator('[data-primary]').click()
const settled = () => page.waitForFunction(() => !window.studentLabDebug.getSceneDiagnostics().animating, { timeout: 7000 })
try {
  await page.goto('http://10.70.160.64:5173/', { waitUntil: 'networkidle' })
  const startup = await state()
  assert.equal(startup.session.started, false)
  assert.deepEqual(startup.scene.tools.sort(), ['P10', 'P20', 'P200', 'P5'])
  assert.equal(startup.scene.graduatedPipettes, 2)
  assert.equal(startup.scene.floatingThirdModel, false)
  assert.equal(startup.scene.modelSource, 'original-labModels')
  assert.equal(startup.scene.cameraDirection, 'frontal')
  assert.ok(startup.scene.drawCalls > 0)
  await primary()
  assert.equal((await state()).scene.cameraMode, 'fixed')
  assert.equal((await state()).scene.focusComplete, true)
  await page.locator('[data-view="free"]').click()
  assert.equal((await state()).scene.cameraMode, 'free')
  await page.locator('[data-view="focus"]').click()
  assert.equal((await state()).scene.cameraMode, 'fixed')

  async function point(id) {
    const current = await state()
    const point = current.scene.entityPoints.find(item => item.id === id)
    assert.ok(point?.visible, `3D object not visible: ${id}; ` + JSON.stringify(current.scene.framedEntities))
    return point
  }
  async function clickEntity(id, expectMotion = false) {
    await settled()
    const p = await point(id)
    const animationCount = (await state()).scene.animationCount
    await page.mouse.click(p.x, p.y)
    if (expectMotion) assert.ok((await state()).scene.animationCount > animationCount, `Missing model animation after ${id}`)
    await settled()
  }
  async function dragEntity(fromId, toId) {
    await settled()
    const from = await point(fromId), to = await point(toId)
    const animationCount = (await state()).scene.animationCount
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    await page.mouse.move(to.x, to.y, { steps: 7 })
    assert.equal((await state()).scene.cameraMode, 'follow')
    await page.mouse.up()
    assert.ok((await state()).scene.animationCount > animationCount, `Missing drop/return animation: ${fromId} -> ${toId}`)
    await settled()
  }

  await clickEntity('tipbox', true)
  await clickEntity('reagent:buffer', true)
  await page.locator('[data-volume]').fill('7.3')
  assert.equal(await page.locator('[data-volume]').inputValue(), '7.3')
  await dragEntity('tool:P20', 'reagent:buffer')
  await dragEntity('tool:P20', 'reaction')
  assert.equal((await state()).session.needsReset, true, JSON.stringify(await state()))
  assert.equal((await state()).session.stepIndex, 0)
  await primary()

  const actionEntities = {
    'r1-mix': ['reaction', 'reaction'], 'r1-place': ['equipment'],
    'r2-mix': ['reaction', 'equipment'], 'r2-heat': ['quench', 'quench', 'quench'],
    'r2-dry': ['prep-station', 'prep-station'], 'r2-filter': ['filter', 'filter'],
    'r1-filter': ['sample', 'filter'], 'r3-place': ['reaction', 'equipment'],
    'r3-prepare': ['sample', 'prep-station', 'filter'],
  }
  async function transferAction() {
    const current = await state()
    const step = current.route.steps[current.session.stepIndex]
    const s = current.session
    if (s.needsReset) return primary()
    if (s.cycleDispensed) {
      const assist = page.locator('[data-assist]')
      if (await assist.count()) return assist.click()
      return clickEntity('tool:' + s.selectedTool)
    }
    if (step.cold && !s.retrieved) return clickEntity('ice')
    if (['P20', 'P200'].includes(s.selectedTool) && !s.tipAttached) return clickEntity('tipbox', true)
    if (!s.opened) return clickEntity(step.source, true)
    if (!s.aspirated) {
      await page.locator('[data-volume]').fill(String(step.expectedUl / (['P5', 'P10'].includes(s.selectedTool) ? 1000 : 1)))
      return dragEntity('tool:' + s.selectedTool, step.source)
    }
    return dragEntity('tool:' + s.selectedTool, step.target)
  }
  async function runRoute(routeId) {
    let current = await state()
    if (!current.session.started) await primary()
    let guard = 0, sawResults = false, previousProgress = '', stagnant = 0
    while (!(await state()).session.complete && guard++ < 500) {
      current = await state()
      const step = current.route.steps[current.session.stepIndex]
      const progress = JSON.stringify([step.id, current.session.actionIndex, current.session.retrieved, current.session.tipAttached, current.session.opened, current.session.aspirated, current.session.cycleDispensed, current.session.repetition, current.session.hplcStage, current.session.weighed, current.session.needsReset])
      stagnant = progress === previousProgress ? stagnant + 1 : 0
      previousProgress = progress
      assert.ok(stagnant < 3, `No 3D progress at ${routeId}/${step.id}: ` + JSON.stringify({ session: current.session, down: current.scene.lastDown, drop: current.scene.lastDrop }))
      assert.equal(current.scene.focusComplete, true, `Incomplete frontal framing at ${routeId}/${step.id}: ` + JSON.stringify({ points: current.scene.entityPoints.filter(point => current.scene.framedEntities.includes(point.id)), tools: current.scene.toolPositions, fit: current.scene.lastFit, history: current.scene.focusHistory }))
      assert.ok(Math.abs(current.scene.camera.position[0] - current.scene.camera.target[0]) < 1e-6, 'Step camera is not frontal')
      if (step.kind === 'transfer') await transferAction()
      else if (step.kind === 'settings') {
        for (const field of step.fields) await page.locator(`[data-setting="${field.key}"]`).fill(String(field.expected))
        await clickEntity('equipment')
      } else if (step.kind === 'mass') {
        if (!current.session.weighed) {
          await page.locator('[data-mass]').fill(String(step.expectedG))
          await clickEntity('balance')
        } else await clickEntity('reaction')
      } else if (step.kind === 'hplc') {
        if (current.session.hplcStage === 'settings') for (const field of step.fields) await page.locator(`[data-setting="${field.key}"]`).fill(String(field.expected))
        await clickEntity(current.session.hplcStage === 'inject' ? 'injection-tray' : 'hplc')
        const after = await state()
        if (after.session.hplcStage === 'results') {
          assert.equal(await page.locator('.chromatogram').count(), current.route.hplc.results.length)
          assert.equal(await page.locator('.peak-table').count(), current.route.hplc.results.length)
          sawResults = true
        }
      } else if (step.kind === 'action') await clickEntity(actionEntities[step.id][current.session.actionIndex])
      else if (step.kind === 'timeline') await clickEntity('equipment')
      else await primary()
    }
    const completed = await state()
    assert.ok(guard < 500, `${routeId} model-driven flow did not finish`)
    assert.equal(completed.session.complete, true)
    assert.equal(completed.session.sampleCount, completed.route.hplc.results.length)
    assert.equal(sawResults, true)
    assert.ok(completed.session.log.some(entry => entry.kind === 'result' && entry.text.includes('全流程完成')))
    console.log(JSON.stringify({ route: routeId, steps: completed.route.steps.length, samples: completed.session.sampleCount, interactions: guard, complete: true }))
  }

  const routes = (process.env.LAB_ROUTES ?? 'R1,R2,R3').split(',')
  for (const route of routes) {
    await page.locator(`[data-route="${route}"]`).click()
    await runRoute(route)
  }
  await page.reload({ waitUntil: 'networkidle' })
  for (const route of routes) {
    await page.locator(`[data-route="${route}"]`).click()
    assert.equal((await state()).session.complete, true)
  }
  assert.deepEqual(errors, [], 'Unexpected browser errors: ' + JSON.stringify(errors))
  console.log(JSON.stringify({ probe: 'original-models-student-three-routes', webgl: true, modelDrivenTransfers: true, animations: true, frontalFraming: true, wrongVolumeBlocked: true, arbitraryInput: true, errors: 0 }))
} finally {
  await browser.close()
}
