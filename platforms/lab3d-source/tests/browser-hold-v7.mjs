import assert from 'node:assert/strict'
import fs from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright'
import {createBrowserEvidenceDirectory} from './browserEvidence.mjs'

export async function runHold(namespace = 'refinement-v7') {
  const evidenceDirectory = await createBrowserEvidenceDirectory(namespace)
  const videoDirectory = `${evidenceDirectory}/video`
  fs.mkdirSync(videoDirectory)
  const browser = await chromium.launch({headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage']})
  try {
    const page = await browser.newPage({viewport: {width: 1440, height: 900}, recordVideo: {dir: videoDirectory}})
    await page.addInitScript(data => localStorage.setItem('flavoglycolab.immersive.v4', data), fs.readFileSync('handoff/evidence/refinement-v4/R1-aspirate.json', 'utf8'))
    await page.goto('http://127.0.0.1:5176/', {waitUntil: 'networkidle'})
    await page.waitForFunction(() => window.studentLabDebug && !window.studentLabDebug.getSceneDiagnostics().moving)
    const state = () => page.evaluate(() => ({
      snapshot: window.studentLabDebug.getSnapshot(),
      instruction: window.studentLabDebug.getInstruction(),
      diagnostics: window.studentLabDebug.getSceneDiagnostics(),
    }))
    const before = await state()
    assert.equal(before.instruction.kind, 'hold')
    const point = before.diagnostics.parts.find(part => part.id === before.instruction.source)
    await page.mouse.move(point.x, point.y)
    await page.mouse.down()
    await page.waitForTimeout(180)
    const held = await state()
    assert.equal(held.snapshot.physical.events.length, before.snapshot.physical.events.length, 'holding must not commit early')
    assert.equal(held.snapshot.aspirated, false)
    await page.waitForTimeout(220)
    await page.mouse.up()
    const after = await state()
    assert.equal(after.snapshot.aspirated, true)
    assert.equal(after.snapshot.physical.events.length, before.snapshot.physical.events.length + 1)
    assert.equal(after.diagnostics.animating, false, 'manual aspiration must not replay a cinematic')
    await page.waitForTimeout(1500)
    assert.equal((await state()).snapshot.physical.events.length, after.snapshot.physical.events.length)
    console.log('PASS hold preview / commit on release / no automatic replay or next operation')
    await page.close()
  } finally {
    await browser.close()
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await runHold()
}
