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
    await page.locator('#paper-notebook[open]').waitFor()
    pages.push(page)
  }
  for (const id of ['Pei2019', 'Zhang2015', 'Niu2024']) {
    const text = []
    for (const page of pages) {
      await page.locator(`[data-notebook-tab=${id}]`).click()
      const guide = page.locator(`#notebook-page-${id} .notebook-reading-guide`)
      await guide.locator('summary').click()
      assert.equal(await guide.locator('.notebook-digest-card').count(), 4)
      text.push((await guide.innerText()).replace(/\s+/g, ' ').trim())
    }
    assert.equal(text[0], text[1], `${id} wording and reported values must match the historical guide`)
  }
  console.log('three paper guides match historical wording and reported values')
} finally { await browser.close() }
