import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright'
import {createBrowserEvidenceDirectory} from './browserEvidence.mjs'

export async function runPublished(namespace = 'refinement-v4') {
  const evidenceDirectory = await createBrowserEvidenceDirectory(namespace)
  const browser = await chromium.launch({headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage']})
  try {
    for (const width of [1440, 768, 390]) {
      const page = await browser.newPage({viewport: {width, height: 900}})
      const errors = []
      page.on('pageerror', error => errors.push(error.message))
      await page.goto('http://127.0.0.1:5175/', {waitUntil: 'networkidle'})
      await page.waitForFunction(() => !!window.studentLabDebug?.getSceneDiagnostics())
      for (const route of ['R2', 'R3', 'R1']) {
        await page.locator(`[data-route="${route}"]`).click()
        await page.waitForFunction(() => !window.studentLabDebug.getSceneDiagnostics().moving)
        assert.equal(await page.evaluate(() => window.studentLabDebug.getRoute().id), route)
      }
      assert.equal(await page.locator('#zones button').count(), 3)
      assert.equal(await page.locator('#guide [data-recover]').count(), 2)
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      if (width === 1440) {
        for (const zone of ['prep', 'reaction', 'analysis']) {
          await page.locator(`[data-zone="${zone}"]`).click()
          await page.waitForFunction(() => !window.studentLabDebug.getSceneDiagnostics().moving)
        }
      }
      await page.screenshot({path: `${evidenceDirectory}/published-${width}.png`})
      assert.deepEqual(errors, [])
      console.log('PASS published routes/zones/layout', width)
      await page.close()
    }
  } finally {
    await browser.close()
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await runPublished()
}
