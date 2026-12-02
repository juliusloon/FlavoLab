import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { freshState, STORAGE_KEY } from '../portal/legacy/student/lab-state.js'

const base = (process.env.FRONTEND_URL || 'http://127.0.0.1:8789/').replace(/\/$/, '')
const state = freshState()
const previous = JSON.parse(JSON.stringify(state.current))
previous.id = 'record-before'
previous.route = 'R2'
previous.savedAt = '2026-11-10T08:30:00.000Z'
previous.reason = '历史比较记录'
state.records = [previous]
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.addInitScript(({ key, value }) => localStorage.setItem(key, JSON.stringify(value)), { key: STORAGE_KEY, value: state })
  await page.goto(base + '/#/records', { waitUntil: 'networkidle' })
  await page.locator('#compare-record').waitFor()
  await page.evaluate(() => { window.recordTableBefore = document.querySelector('table.comparison') })
  await page.locator('#compare-record').selectOption('record-before')
  await page.getByText('历史比较记录').waitFor()
  assert.equal(await page.evaluate(() => window.recordTableBefore === document.querySelector('table.comparison')), true)
  assert.deepEqual(errors, [])
  console.log('records comparison updates without replacing the Vue view')
} finally {
  await browser.close()
}
