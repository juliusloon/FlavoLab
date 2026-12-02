import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { freshState, STORAGE_KEY } from '../portal/legacy/student/lab-state.js'
const base = (process.env.FRONTEND_URL || 'http://127.0.0.1:8789/').replace(/\/$/, '')
const state = freshState()
state.current.exploration = { step: 4, papers: [] }
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  await page.addInitScript(({ key, value }) => {
    localStorage.setItem(key, JSON.stringify(value))
    const original = Storage.prototype.setItem
    Storage.prototype.setItem = function (name, data) {
      if (name === key && window.failNoteSave) throw new Error('storage unavailable')
      return original.call(this, name, data)
    }
  }, { key: STORAGE_KEY, value: state })
  await page.goto(base + '/#/notebook', { waitUntil: 'networkidle' })
  await page.locator('#paper-notebook[open]').waitFor()
  await page.locator('[data-notebook-tab=Pei2019]').click()
  await page.locator('#notebook-page-Pei2019 .notebook-personal-notes summary').click()
  const input = page.locator('[data-paper-note=Pei2019]')
  await input.fill('阅读笔记保留')
  assert.equal(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).current.paperNotes.Pei2019, STORAGE_KEY), '阅读笔记保留')
  await page.evaluate(() => { window.failNoteSave = true })
  await input.fill('尚未保存的修改')
  await page.locator('[data-note-status=Pei2019]:visible').waitFor()
  assert.equal(await input.inputValue(), '尚未保存的修改')
  assert.equal(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).current.paperNotes.Pei2019, STORAGE_KEY), '阅读笔记保留')
  console.log('paper notes save and storage failure behavior pass')
} finally { await browser.close() }
