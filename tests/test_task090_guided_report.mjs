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
    await page.addInitScript(({ key, value }) => (!localStorage.getItem(key) && localStorage.setItem(key, JSON.stringify(value))), { key: STORAGE_KEY, value: state })
    await page.goto(base + path + '#/notebook', { waitUntil: 'networkidle' })
    await page.locator('#notebook-page-report .nb-report-paper').waitFor()
    pages.push(page)
  }
  const read = async page => (await page.locator('#notebook-page-report .nb-report-paper').innerText()).replace(/\s+/g, ' ').trim()
  assert.equal(await read(pages[0]), await read(pages[1]))
  await pages[0].evaluate(() => { window.reportBefore = document.querySelector('#notebook-page-report .nb-report-paper') })
  await pages[0].locator('[data-notebook-tab=Pei2019]').click()
  await pages[0].locator('[data-notebook-tab=report]').click()
  assert.equal(await pages[0].evaluate(() => window.reportBefore === document.querySelector('#notebook-page-report .nb-report-paper')), true)
  await pages[0].getByLabel('姓名').fill('测试署名')
  assert.equal(await pages[0].evaluate(key => JSON.parse(localStorage.getItem(key)).current.notebook.reportInfo.name, STORAGE_KEY), '测试署名')
  await pages[0].reload()
  assert.equal(await pages[0].getByLabel('姓名').inputValue(), '测试署名')
  console.log('guided report text and author persistence pass')
} finally { await browser.close() }
