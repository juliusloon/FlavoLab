import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { freshState, STORAGE_KEY } from '../portal/legacy/student/lab-state.js'
const base = (process.env.FRONTEND_URL || 'http://127.0.0.1:8789/').replace(/\/$/, '')
const state = freshState(); state.current.exploration = { step: 4, papers: [] }
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.addInitScript(({ key, value }) => localStorage.setItem(key, JSON.stringify(value)), { key: STORAGE_KEY, value: state })
  await page.goto(base + '/#/home', { waitUntil: 'networkidle' })
  assert.ok(await page.locator('#nav-home').count())
  assert.match(await page.locator('#save-status').innerText(), /.+/)
  // home settings entry opens the same dialog
  await page.locator('[data-action="home-settings"]').click()
  await page.locator('#settings-dialog[open]').waitFor()
  await page.getByRole('button', { name: '关闭设置' }).click()
  // workbench: workspace menu popover + settings + save status visible
  await page.goto(base + '/#/stage/1', { waitUntil: 'networkidle' })
  await page.locator('#workspace-more').click()
  await page.waitForTimeout(300)
  assert.ok(await page.evaluate(() => document.querySelector('#workspace-menu').matches(':popover-open')))
  await page.keyboard.press('Escape')
  await page.waitForTimeout(200)
  await page.locator('#workspace-more').click()
  await page.waitForTimeout(200)
  await page.locator('#settings-button').click()
  await page.locator('#settings-dialog[open]').waitFor()
  // nav-home confirm on learning page (before toggling developer mode)
  await page.locator('#settings-dialog').evaluate(d => d.close('cancel'))
  await page.locator('#nav-home').click()
  await page.locator('#home-confirm-dialog[open]').waitFor()
  await page.locator('#home-confirm-dialog button[value="cancel"]').click()
  assert.equal(await page.locator('#home-confirm-dialog[open]').count(), 0)
  // developer mode toggle via the settings dialog
  await page.locator('#workspace-more').click()
  await page.waitForTimeout(200)
  await page.locator('#settings-button').click()
  await page.locator('#settings-dialog[open]').waitFor()
  await page.locator('#developer-mode').check()
  await page.waitForTimeout(400)
  await page.locator('#settings-dialog').evaluate(d => d.close('cancel'))
  assert.deepEqual(errors, [])
  console.log('site chrome: menu, settings, developer mode, home confirm pass')
} finally { await browser.close() }
