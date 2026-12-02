import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { freshState, STORAGE_KEY } from '../portal/legacy/student/lab-state.js'
const base = (process.env.FRONTEND_URL || 'http://127.0.0.1:8789/').replace(/\/$/, '')
const state = freshState(); state.current.exploration = { step: 4, papers: [] }
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.addInitScript(({ key, value }) => localStorage.setItem(key, JSON.stringify(value)), { key: STORAGE_KEY, value: state })
  let fail = true
  await page.route('**/api/paper/Pei2019', route => {
    if (fail && route.request().method() === 'HEAD') return route.fulfill({ status: 503, body: '' })
    return route.continue()
  })
  await page.goto(base + '/#/notebook', { waitUntil: 'networkidle' })
  await page.locator('[data-notebook-tab=Pei2019]').click()
  const panel = page.locator('#notebook-page-Pei2019')
  await panel.getByText('论文 PDF 暂不可用，请重试或在新标签页打开。').waitFor()
  fail = false
  await panel.locator('[data-notebook-retry]').click()
  await panel.locator('.notebook-pdf-content[data-pdf-ready="true"]').waitFor({ timeout: 30000 })
  assert.equal(await panel.locator('.notebook-pdf-content').getAttribute('data-pdf-source'), 'Pei2019')
  assert.ok(Number(await panel.locator('.notebook-pdf-content').getAttribute('data-page-count')) > 0)
  await page.locator('[data-notebook-close]').click()
  await page.locator('#notebook-launcher').click()
  await page.locator('[data-notebook-tab=Pei2019]').click()
  await panel.locator('.notebook-pdf-content[data-pdf-ready="true"]').waitFor()
  assert.deepEqual(errors, [])
  console.log('PDF failure, retry, source and reopen pass')
} finally { await browser.close() }
