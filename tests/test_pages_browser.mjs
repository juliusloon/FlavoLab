import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { freshState, STORAGE_KEY } from '../portal/legacy/student/lab-state.js'

const base = new URL(process.env.FRONTEND_URL || 'http://127.0.0.1:8767/')
const output = process.env.QA_OUTPUT
if (output) await mkdir(output, { recursive: true })
const browser = await chromium.launch({
  args: ['--enable-unsafe-swiftshader', '--disable-dev-shm-usage'],
  ...(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {}),
})
const results = []
const legacyNote = '跨页面验证：此前保存的人工阅读笔记'
const heading = (page, name) => page.locator('main').getByRole('heading', { name, exact: true })
const route = (page, hash) => page.goto(new URL(hash, base).href)

try {
  for (const width of [1440, 900, 375]) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce' })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
    await page.route('**/api/health', request => request.fulfill({ json: { configured: false } }))
    await page.goto(base.href)
    await page.locator('#home-title').waitFor()
    const state = freshState()
    state.current.paperNotes.Pei2019 = legacyNote
    await page.evaluate(({ key, value }) => localStorage.setItem(key, JSON.stringify(value)), { key: STORAGE_KEY, value: state })
    await page.reload()

    // A direct address must not advance the introduction or erase a draft.
    await route(page, '#/intro/3')
    await heading(page, '这一页尚未解锁').waitFor()
    assert.equal(await page.getByRole('button', { name: '← 返回上一页' }).count(), 1)
    assert.equal(await page.getByRole('link', { name: '继续当前练习' }).count(), 2)
    const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)).current, STORAGE_KEY)
    assert.deepEqual(saved.exploration, state.current.exploration)
    assert.equal(saved.paperNotes.Pei2019, legacyNote)
    await page.getByRole('link', { name: '返回实验总览' }).click()
    await page.locator('#home-title').waitFor()

    // Follow the current steps and verify browser history and refresh.
    await page.getByRole('button', { name: '开始学习', exact: true }).click()
    await page.waitForURL(url => url.hash === '#/intro/1')
    await page.getByRole('button', { name: '了解合成难点', exact: true }).click()
    await page.waitForURL(url => url.hash === '#/intro/2')
    await page.goBack()
    await page.waitForURL(url => url.hash === '#/intro/1')
    await page.getByRole('button', { name: '了解合成难点', exact: true }).waitFor()
    await page.goForward()
    await page.waitForURL(url => url.hash === '#/intro/2')
    await page.reload()
    await page.locator('.intro-act[data-act="2"]').waitFor()
    assert.equal(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).current.exploration.step, STORAGE_KEY), 2)

    // Route aliases resolve to current views while keeping historic text readable.
    await route(page, '#/bad-address')
    await heading(page, '页面未找到').waitFor()
    await route(page, '#/papers?stage=4&tab=analysis')
    await page.waitForURL(url => url.hash === '#/experiments?view=literature')
    await heading(page, '文献与方法资料').waitFor()
    assert.equal(await page.locator('.course-literature-card').count(), 5)
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
    if (output) await page.screenshot({ path: join(output, `${width}-literature.png`) })

    await route(page, '#/records')
    await page.waitForURL(url => url.hash === '#/experiments?view=history')
    await heading(page, '实验记录').waitFor()
    await route(page, '#/notebook')
    const notebook = page.getByRole('dialog', { name: '实验记录本' })
    await notebook.waitFor()
    await notebook.locator('#course-book-tab-Pei2019').click()
    await notebook.getByText('此前保存的阅读笔记', { exact: true }).click()
    await notebook.getByText(legacyNote, { exact: true }).waitFor()
    await notebook.getByRole('button', { name: '关闭实验记录本' }).click()
    assert.equal(await notebook.isVisible(), false)
    assert.deepEqual(errors, [], `browser errors at ${width}px`)
    results.push({ width, views: ['locked introduction', 'intro history and reload', 'unknown', 'literature', 'records', 'legacy note'] })
    await page.close()
  }
  if (output) await writeFile(join(output, 'results.json'), JSON.stringify(results, null, 2))
  console.log(JSON.stringify({ results, output }))
} finally {
  await browser.close()
}
