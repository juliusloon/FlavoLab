import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const base = new URL(process.env.FRONTEND_URL || 'http://127.0.0.1:8767/')
const browser = await chromium.launch()

try {
  for (const width of [1440, 390]) {
    const context = await browser.newContext({ viewport: { width, height: 900 } })
    const page = await context.newPage()
    const requests = []
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.route('**/api/tutor', async route => {
      let resolve
      const response = new Promise(done => { resolve = done })
      requests.push({ payload: route.request().postDataJSON(), resolve })
      await route.fulfill(await response)
    })
    const respond = (index, answer, status = 200) => requests[index].resolve({
      status, json: status === 200 ? { mode: 'model', answer } : { error: '模拟暂不可用' },
    })
    const waitForRequests = async count => {
      await page.waitForFunction(() => document.querySelector('main .ai-guide-panel')?.getAttribute('aria-busy') === 'true')
      await assert.doesNotReject(async () => {
        for (let i = 0; i < 100 && requests.length < count; i++) await page.waitForTimeout(10)
        assert.equal(requests.length, count)
      })
    }

    await page.goto(new URL('#/experiments', base).href)
    await page.getByRole('button', { name: '开始这项比较', exact: true }).first().click()
    const guide = page.locator('main .ai-learning-guide')
    const panel = guide.locator('.ai-guide-panel')
    const toggle = () => guide.getByRole('button', { name: /^(收起 )?AI 引导学习$/ })
    const draft = page.getByRole('textbox', { name: '初步判断', exact: true })
    await draft.fill('本轮初始草稿')
    await toggle().click()
    await waitForRequests(1)
    await toggle().click()
    assert.equal(await panel.isVisible(), false)
    await toggle().click()
    assert.equal(requests.length, 1)

    // A failure received while collapsed must remain available for explicit retry.
    await toggle().click()
    respond(0, '', 503)
    await page.waitForFunction(() => document.querySelector('main .ai-guide-panel')?.getAttribute('aria-busy') === 'false')
    assert.equal(await panel.isVisible(), false)
    await toggle().click()
    await guide.getByRole('button', { name: '重试', exact: true }).waitFor()
    await page.waitForTimeout(100)
    assert.equal(requests.length, 1, 'reopening a failed request must not automatically retry')
    await guide.getByRole('button', { name: '重试', exact: true }).click()
    await waitForRequests(2)
    await toggle().click()
    respond(1, '模拟当前建议')
    await page.waitForFunction(() => document.querySelector('main .ai-guide-panel')?.getAttribute('aria-busy') === 'false')
    assert.equal(await panel.isVisible(), false)
    await toggle().click()
    await guide.getByText('模拟当前建议', { exact: true }).waitFor()
    assert.equal(requests.length, 2)

    await draft.fill('旧上下文')
    await guide.getByRole('button', { name: '获取当前建议', exact: true }).click()
    await waitForRequests(3)
    await draft.fill('新上下文')
    await guide.getByRole('button', { name: '获取当前建议', exact: true }).dblclick()
    await waitForRequests(4)
    assert.equal(requests[3].payload.context.plan, '新上下文')
    respond(2, '过期建议不应显示')
    await page.waitForTimeout(100)
    assert.equal(await guide.getByText('过期建议不应显示', { exact: true }).count(), 0)
    assert.equal(await panel.getAttribute('aria-busy'), 'true')
    respond(3, '模拟更新后的建议')
    await guide.getByText('模拟更新后的建议', { exact: true }).waitFor()
    assert.equal(requests.length, 4)
    assert.deepEqual(errors, [])
    await context.close()
  }
  console.log('AI guide desktop/mobile: pending and failed reopen, explicit retry, hidden success, context invalidation and duplicate-request protection passed.')
} finally {
  await browser.close()
}
