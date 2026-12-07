import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { freshState, STORAGE_KEY } from '../portal/legacy/student/lab-state.js'

const base = new URL(process.env.FRONTEND_URL || 'http://127.0.0.1:8767/')
const output = process.env.QA_OUTPUT
if (output) await mkdir(output, { recursive: true })

const browser = await chromium.launch({
  args: ['--enable-unsafe-swiftshader', '--disable-dev-shm-usage'],
})
const failures = []

async function openHome(viewport, label) {
  const page = await browser.newPage({ viewport, reducedMotion: 'reduce' })
  page.on('pageerror', error => failures.push(error.message))
  page.on('console', message => {
    if (message.type() === 'error') failures.push(message.text())
  })
  page.on('response', response => {
    if (response.status() >= 400) failures.push(`${response.status()} ${response.url()}`)
  })
  page.on('request', request => {
    const url = new URL(request.url())
    if (['http:', 'https:'].includes(url.protocol) && url.origin !== base.origin) {
      failures.push(`Unexpected request to ${url.origin}`)
    }
  })
  const response = await page.goto(base.href)
  assert.equal(response.status(), 200)
  const title = page.locator('h1#home-title')
  await title.waitFor()
  assert.match(await page.title(), /^FlavoLab(?: ·|$)/)
  assert.match((await title.textContent()).replace(/\s+/g, ''), /智能算法驱动的药物逆合成路线设计/)
  if (output) await page.screenshot({ path: join(output, `${label}.png`) })
  await page.getByRole('button', { name: '开始学习', exact: true }).click()
  await page.waitForURL(url => url.hash.startsWith('#/intro/'))
  await page.getByRole('button', { name: '了解合成难点', exact: true }).waitFor()
  return page
}

try {
  const desktop = await openHome({ width: 1440, height: 1000 }, 'desktop')
  await desktop.goto(new URL('#/experiments', base).href)
  const tasks = desktop.getByRole('heading', { name: '选择本次实验任务', exact: true })
  await tasks.waitFor()
  assert.equal(await desktop.getByRole('button', { name: '开始这项比较', exact: true }).count(), 2)
  const standard = desktop.getByRole('button', { name: '先做一条标准实验', exact: true })
  await standard.click()
  assert.equal(await standard.getAttribute('aria-pressed'), 'true')

  await desktop.goto(new URL('#/experiments?view=prepare&route=r2', base).href)
  await desktop.getByRole('button', { name: '进入 3D 实验台', exact: true }).click()
  await desktop.frameLocator('.course-bench iframe').locator('canvas').waitFor({ timeout: 45_000 })
  const lab = desktop.frames().find(frame => new URL(frame.url()).searchParams.get('protocol') === '3')
  assert.ok(lab)
  assert.equal(new URL(lab.url()).origin, base.origin)
  await lab.waitForFunction(() => Boolean(window.studentLabDebug?.getCourse()?.plan))
  assert.match(await lab.title(), /^FlavoLab ·/)
  const runId = new URL(lab.url()).searchParams.get('session')
  assert.ok(runId)
  assert.equal(await desktop.evaluate(id => {
    const record = localStorage.getItem('flavoglycolab.course.host.v1.' + id)
    return JSON.parse(record)?.plan?.runId
  }, runId), runId)
  await desktop.reload()
  await desktop.frameLocator('.course-bench iframe').locator('canvas').waitFor({ timeout: 45_000 })
  const restored = desktop.frames().find(frame => new URL(frame.url()).searchParams.get('session') === runId)
  assert.ok(restored)
  await restored.waitForFunction(() => Boolean(window.studentLabDebug?.getCourse()?.plan))

  const legacyNote = freshState()
  legacyNote.current.paperNotes.Pei2019 = '兼容入口验证：保留人工阅读笔记'
  await desktop.evaluate(({ key, value }) => localStorage.setItem(key, value), { key: STORAGE_KEY, value: JSON.stringify(legacyNote) })
  for (const [entry, hash] of [
    ['lab/', '#/experiments'],
    ['index.html', '#/experiments'],
    ['case.html', '#/experiments?view=literature'],
    ['data.html?route=R1&q=3830', '#/experiments?view=literature'],
    ['components.html', '#/experiments'],
  ]) {
    await desktop.goto(new URL(entry, base).href)
    await desktop.waitForURL(url => url.hash === hash && url.pathname === base.pathname)
    await desktop.locator('main h1').waitFor()
    assert.equal(await desktop.evaluate(key => JSON.parse(localStorage.getItem(key)).current.paperNotes.Pei2019, STORAGE_KEY), legacyNote.current.paperNotes.Pei2019)
  }
  await desktop.goto(new URL('#/experiments?view=literature', base).href)
  const pdfs = desktop.locator('.course-literature-card a', { hasText: /阅读.* PDF/ })
  await pdfs.first().waitFor()
  assert.ok(await pdfs.count() >= 5)
  for (const link of await pdfs.all()) {
    const url = new URL(await link.getAttribute('href'), base)
    assert.equal(url.origin, base.origin)
    const response = await desktop.request.head(url.href)
    assert.equal(response.status(), 200, url.pathname)
    assert.match(response.headers()['content-type'], /application\/pdf/)
  }
  await openHome({ width: 390, height: 844 }, 'mobile')
  assert.deepEqual(failures, [])
  console.log('FlavoLab desktop and mobile branding, 3D plan and storage continuity, compatibility route, and literature PDFs passed.')
} finally {
  await browser.close()
}
