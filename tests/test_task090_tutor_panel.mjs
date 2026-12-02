import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { freshState, STORAGE_KEY } from '../portal/legacy/student/lab-state.js'

const base = (process.env.FRONTEND_URL || 'http://127.0.0.1:8789/').replace(/\/$/, '')
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  const state = freshState()
  state.current.exploration = { step: 4, papers: [] }
  await page.addInitScript(({ key, value }) => localStorage.setItem(key, JSON.stringify(value)), { key: STORAGE_KEY, value: state })
  await page.route('**/api/health', route => route.fulfill({ json: { configured: true } }))
  await page.route('**/api/tutor', route => route.fulfill({ json: { mode: 'model', answer: '导师回复 **要点**' } }))
  await page.goto(base + '/#/stage/1', { waitUntil: 'networkidle' })

  await page.locator('#tutor-launcher').click()
  await page.locator('#tutor-panel:popover-open, #tutor-panel:not([hidden])').waitFor()
  assert.equal(await page.locator('#chat .chat-empty').count(), 1)
  assert.match(await page.locator('#tutor-context').innerText(), /当前：/)
  await page.locator('#suggest-question').click()
  assert.ok((await page.locator('#question').inputValue()).length > 0)

  await page.locator('#question').fill('测试问题')
  await page.locator('#chat-form').evaluate(form => form.requestSubmit())
  await page.locator('#chat .chat-message.user').waitFor()
  assert.equal(await page.locator('#chat .chat-message.user .message-text').innerText(), '测试问题')
  await page.locator('#chat .chat-message.assistant').waitFor()
  assert.match(await page.locator('#chat .chat-message.assistant .message-text').innerHTML(), /<strong>要点<\/strong>/)
  assert.match(await page.locator('#chat .chat-message.assistant .message-label').innerText(), /Qwen · 实时回复/)
  assert.equal(await page.locator('#question').inputValue(), '')

  const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)).current.chat, STORAGE_KEY)
  assert.equal(saved.at(-1).content, '导师回复 **要点**')

  await page.route('**/api/tutor', route => route.fulfill({ status: 503, body: '' }))
  await page.locator('#question').fill('第二次问题')
  await page.locator('#chat-form').evaluate(form => form.requestSubmit())
  await page.locator('#ai-error:not(:empty)').waitFor()
  assert.equal(await page.locator('#question').inputValue(), '第二次问题')
  assert.equal(await page.locator('#chat .chat-message').count(), 3)
  assert.deepEqual(errors, [])
  console.log('tutor panel chat, suggestion, persistence and error recovery pass')
} finally {
  await browser.close()
}
