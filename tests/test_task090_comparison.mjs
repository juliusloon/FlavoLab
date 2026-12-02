import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { freshState, STORAGE_KEY } from '../portal/legacy/student/lab-state.js'
const base = (process.env.FRONTEND_URL || 'http://127.0.0.1:8789/').replace(/\/$/, '')
const state = freshState(); state.current.exploration = { step: 4, papers: [] }
const browser = await chromium.launch()
try {
  const pages = []
  for (const path of ['/', '/lab/']) {
    const page = await browser.newPage()
    await page.addInitScript(({ key, value }) => localStorage.setItem(key, JSON.stringify(value)), { key: STORAGE_KEY, value: state })
    await page.goto(base + path + '#/notebook', { waitUntil: 'networkidle' })
    await page.locator('[data-notebook-tab=compare]').click()
    pages.push(page)
  }
  for (const tab of ['all', 'analysis']) {
    const texts = []
    for (const page of pages) {
      await page.locator(`#notebook-page-compare [data-compare-route=${tab}]`).click()
      texts.push((await page.locator('#notebook-page-compare').innerText()).replace(/\s+/g, ' ').trim())
    }
    assert.equal(texts[0], texts[1], `${tab} comparison must match the historical content`)
  }
  await pages[0].locator('#notebook-page-compare [data-compare-route=all]').click()
  await pages[0].locator('#notebook-page-compare [data-notebook=Pei2019]').click()
  await pages[0].locator('#notebook-page-Pei2019:visible').waitFor()
  console.log('comparison content, switch and paper navigation pass')
} finally { await browser.close() }
