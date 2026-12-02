import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { freshState, STORAGE_KEY } from '../portal/legacy/student/lab-state.js'
const base = (process.env.FRONTEND_URL || 'http://127.0.0.1:8789/').replace(/\/$/, '')
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.addInitScript(({ key, value }) => localStorage.setItem(key, JSON.stringify(value)), { key: STORAGE_KEY, value: freshState() })
  await page.goto(base + '/#/home', { waitUntil: 'networkidle' })
  await page.locator('.home-identities [data-identity]').first().waitFor()
  await page.locator('.home-identities [data-identity="2"]').click()
  await page.waitForTimeout(600)
  assert.match(await page.locator('#identity-detail').innerText(), /苷元|槲皮素/)
  assert.equal(await page.locator('.home-identities .identity-tile.active').getAttribute('data-identity'), '2')
  await page.locator('.home-molecule [data-molecule="reset"]').click()
  await page.getByRole('button', { name: '开始新实验' }).click()
  await page.locator('#confirm-dialog[open]').waitFor()
  await page.locator('#confirm-dialog button[value="cancel"]').click()
  assert.equal(await page.locator('#confirm-dialog[open]').count(), 0)
  assert.deepEqual(errors, [])
  console.log('home hero identities, molecule reset and new-experiment dialog pass')
} finally { await browser.close() }
