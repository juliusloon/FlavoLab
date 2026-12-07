import assert from 'node:assert/strict'
import fs from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright'
import {createRouteSession, currentStep} from '../src/student/session.ts'
import {dispatchPhysical, instruction, tickPhysical} from '../src/student/direct.ts'
import {createBrowserEvidenceDirectory} from './browserEvidence.mjs'

export async function runControls(namespace = 'refinement-v7') {
  const outputDirectory = await createBrowserEvidenceDirectory(namespace)
  function fixture(route, stop) {
    const session = createRouteSession(route)
    for (let index = 0; index < 1500; index += 1) {
      const step = currentStep(session)
      const currentInstruction = instruction(session)
      if (stop(session, step, currentInstruction)) return JSON.stringify({active: route, sessions: {[route]: session}})
      if (currentInstruction.kind === 'adjust') {
        session.volumeText = String(step.expectedUl / (['P5', 'P10'].includes(step.tool) ? 1000 : 1))
        dispatchPhysical(session, {kind: 'tap', source: currentInstruction.source}, 1000)
      } else {
        dispatchPhysical(session, {kind: currentInstruction.kind, source: currentInstruction.source, target: currentInstruction.target}, 1000)
      }
      tickPhysical(session, 10000)
    }
    throw Error('fixture stalled')
  }

  const browser = await chromium.launch({headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage']})
  const settle = page => page.waitForFunction(() => {
    const diagnostics = window.studentLabDebug?.getSceneDiagnostics()
    return diagnostics && !diagnostics.moving && !diagnostics.animating && !diagnostics.procedureRunning && !diagnostics.batching
  }, null, {timeout: 90000})
  const diagnostics = page => page.evaluate(() => window.studentLabDebug.getSceneDiagnostics())
  const snapshot = page => page.evaluate(() => window.studentLabDebug.getSnapshot())
  async function open(state) {
    const page = await browser.newPage({viewport: {width: 1440, height: 900}})
    page.on('pageerror', error => { throw error })
    if (state) await page.addInitScript(data => localStorage.setItem('flavoglycolab.immersive.v4', data), state)
    await page.goto('http://127.0.0.1:5176/', {waitUntil: 'networkidle'})
    await settle(page)
    return page
  }
  async function clickPart(page, id, hold = false) {
    const point = (await diagnostics(page)).parts.find(part => part.id === id)
    assert.ok(point?.visible, `not visible ${id}`)
    await page.mouse.move(point.x, point.y)
    await page.mouse.down()
    if (hold) await page.waitForTimeout(380)
    await page.mouse.up()
  }
  async function restart(page) {
    page.once('dialog', dialog => dialog.accept())
    await page.locator('[data-restart]').click()
    await settle(page)
    await page.waitForTimeout(2800)
    const current = await snapshot(page)
    assert.equal(current.stepIndex, 0)
    assert.equal(current.physical.volumes.reaction, 0)
    assert.equal(current.physical.busyUntil, 0)
    assert.equal(current.physical.events.length, 1)
    assert.equal((await diagnostics(page)).procedureRunning, false)
  }

  try {
    const page = await open()
    assert.ok(await page.locator('[data-playback="skip"]').isVisible())
    assert.ok(await page.locator('[data-playback="skip"]').isDisabled())
    assert.equal(await page.locator('[data-panel-action="procedure"]').count(), 0)
    await page.locator('[data-record]').click()
    await page.keyboard.press('Escape')
    await settle(page)
    const initial = await snapshot(page)
    await page.waitForTimeout(1600)
    assert.deepEqual(await snapshot(page), initial)
    assert.equal(await page.locator('[data-panel-action="procedure"]').count(), 0)
    console.log('PASS manual default / idle state / persistent disabled skip')

    await clickPart(page, 'tool:P20')
    await settle(page)
    await page.locator('[data-number-value]').fill('10')
    await page.locator('[data-panel-action="confirm-number"]').click()
    await settle(page)
    const before = await snapshot(page)
    const target = (await diagnostics(page)).dropTarget
    await page.mouse.click(target.x, target.y)
    await settle(page)
    assert.equal((await snapshot(page)).physical.events.length, before.physical.events.length)
    assert.equal((await snapshot(page)).tipAttached, false)
    console.log('PASS target click cannot perform a drop')

    await page.locator('[data-zone="analysis"]').click()
    await page.waitForFunction(() => {
      const button = document.querySelector('[data-playback="skip"]')
      return !button.disabled && button.textContent.includes('跳过切换')
    })
    await page.locator('[data-playback="skip"]').click()
    await page.waitForTimeout(200)
    assert.equal((await diagnostics(page)).moving, false)
    assert.equal((await snapshot(page)).physical.events.length, before.physical.events.length)
    console.log('PASS camera transition skip / no experiment mutation')
    await page.close()

    const stage = fixture('R1', (session, step, currentInstruction) => step.id === 'r1-water' && session.cycleDispensed && currentInstruction.source === 'reagent:water:cap')
    const stagePage = await open(stage)
    const ids = ['rack', 'tipbox', 'ice', 'reaction-home', 'tool-rack']
    const oldPositions = (await diagnostics(stagePage)).parts.filter(part => ids.includes(part.id)).map(part => [part.id, part.world])
    await clickPart(stagePage, 'reagent:water:cap')
    for (let index = 0; index < 50; index += 1) {
      await stagePage.waitForTimeout(60)
      const currentDiagnostics = await diagnostics(stagePage)
      assert.deepEqual(currentDiagnostics.parts.filter(part => ids.includes(part.id)).map(part => [part.id, part.world]), oldPositions, 'equipment moved during stage transition')
      assert.equal(currentDiagnostics.cameraCollision, false, 'camera entered equipment')
    }
    await settle(stagePage)
    await stagePage.screenshot({path: `${outputDirectory}/stage-transition.png`})
    console.log('PASS stable furniture / camera clearance during stage transition')
    await stagePage.close()

    const filter = fs.readFileSync('handoff/evidence/refinement-v5/R1-filter.json', 'utf8')
    const filterPage = await open(filter)
    await clickPart(filterPage, 'filter:start', true)
    await filterPage.waitForFunction(() => !!window.studentLabDebug.getSnapshot().physical.busyUntil)
    await restart(filterPage)
    const saved = await filterPage.evaluate(() => localStorage.getItem('flavoglycolab.immersive.v4'))
    await filterPage.close()
    const reloadedPage = await open(saved)
    assert.equal((await snapshot(reloadedPage)).stepIndex, 0)
    assert.equal((await snapshot(reloadedPage)).physical.volumes.reaction, 0)
    console.log('PASS restart during filtration / refresh persistence')
    await reloadedPage.close()

    const heat0 = fixture('R2', (session, step) => step.id === 'r2-heat0')
    const heat0Page = await open(heat0)
    assert.equal(await heat0Page.locator('[data-panel-action="procedure"]').count(), 0)
    await heat0Page.close()
    const heat60 = fixture('R2', (session, step) => step.id === 'r2-heat60')
    const heat60Page = await open(heat60)
    assert.equal(await heat60Page.locator('[data-panel-action="procedure"]').count(), 1)
    await heat60Page.locator('[data-panel-action="procedure"]').click()
    await heat60Page.waitForTimeout(250)
    await restart(heat60Page)
    console.log('PASS repeat family eligibility / restart cancels stale worker')
    await heat60Page.close()

    const batchState = fixture('R3', (session, step) => step.id === 'r3-medium' && session.repetition === 1 && !session.cycleDispensed)
    const batchPage = await open(batchState)
    await batchPage.locator('[data-panel-action="batch"]').click()
    await batchPage.waitForFunction(() => window.studentLabDebug.getSceneDiagnostics().batching)
    await batchPage.locator('[data-playback="stop"]').click()
    await settle(batchPage)
    const stoppedEvents = (await snapshot(batchPage)).physical.events.length
    await batchPage.waitForTimeout(1200)
    assert.equal((await snapshot(batchPage)).physical.events.length, stoppedEvents, 'stopped batch continued')
    await batchPage.locator('[data-panel-action="batch"]').click()
    await batchPage.waitForTimeout(220)
    await restart(batchPage)
    console.log('PASS stop batch / resume / restart at same step cancels old worker')
    await batchPage.close()
  } finally {
    await browser.close()
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await runControls()
}
