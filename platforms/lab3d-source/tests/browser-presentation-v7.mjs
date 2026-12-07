import assert from 'node:assert/strict'
import fs from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright'
import {createBrowserEvidenceDirectory} from './browserEvidence.mjs'

export async function runPresentation(namespace = 'refinement-v7') {
  const evidenceDirectory = await createBrowserEvidenceDirectory(namespace)
  const videoDirectory = `${evidenceDirectory}/video`
  fs.mkdirSync(videoDirectory)
  const browser = await chromium.launch({headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage']})
  try {
    const page = await browser.newPage({viewport: {width: 1440, height: 900}, recordVideo: {dir: videoDirectory}})
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.addInitScript(data => localStorage.setItem('flavoglycolab.immersive.v4', data), fs.readFileSync('handoff/evidence/refinement-v5/R1-filter.json', 'utf8'))
    await page.goto('http://127.0.0.1:5176/', {waitUntil: 'networkidle'})
    await page.waitForFunction(() => window.studentLabDebug && !window.studentLabDebug.getSceneDiagnostics().moving)
    const before = await page.evaluate(() => window.studentLabDebug.getSceneDiagnostics())
    const point = before.parts.find(part => part.id === 'filter:start')
    await page.screenshot({path: `${evidenceDirectory}/filter-before.jpg`, type: 'jpeg', quality: 65})
    await page.mouse.move(point.x, point.y)
    await page.mouse.down()
    await page.waitForTimeout(380)
    await page.mouse.up()
    let previous = Infinity
    for (let index = 0; index < 4; index += 1) {
      await page.waitForTimeout(350)
      const diagnostics = await page.evaluate(() => window.studentLabDebug.getSceneDiagnostics())
      assert.deepEqual(diagnostics.camera, before.camera, 'filter camera moved during animation')
      assert.ok(diagnostics.filterAnimation.liquidScale <= previous + 0.001)
      previous = diagnostics.filterAnimation.liquidScale
    }
    await page.locator('[data-playback="skip"]').click()
    await page.waitForTimeout(200)
    assert.equal(await page.evaluate(() => window.studentLabDebug.getSnapshot().physical.volumes.syringe), 0)
    assert.equal(await page.evaluate(() => window.studentLabDebug.getSnapshot().physical.volumes['vial:sample:R1-30min']), 500)
    const events = await page.evaluate(() => window.studentLabDebug.getSnapshot().physical.events.length)
    await page.waitForTimeout(1500)
    assert.equal(await page.evaluate(() => window.studentLabDebug.getSnapshot().physical.events.length), events, 'skip performed next operation')
    assert.equal(await page.evaluate(() => window.studentLabDebug.getSnapshot().physical.busyUntil), 0)
    assert.ok(await page.locator('[data-playback="skip"]').isVisible())
    assert.ok(await page.locator('[data-playback="skip"]').isDisabled())
    assert.deepEqual(errors, [])
    console.log('PASS fixed camera / progressive filtration / skip conserves volume')
    await page.close()
  } finally {
    await browser.close()
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await runPresentation()
}
