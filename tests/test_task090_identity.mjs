import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import { freshState, STORAGE_KEY } from '../portal/legacy/student/lab-state.js'

const out = process.env.QA_OUTPUT || '/tmp/flavoglycolab-task-090-identity'
await fs.mkdir(out, { recursive: true })

function seed() {
  const state = freshState()
  const run = state.current
  run.scoringVersion = 'practice-100-v1'
  run.route = 'R1'
  run.exploration = { step: 3, routeChosen: true, revealed: true, papers: ['R1', 'R2', 'R3'] }
  for (let i = 1; i <= 16; i += 1) {
    run.learning.entries[String(i).padStart(2, '0')] = { choice: '', note: 'admin7', status: 'recorded', checkedAt: '2026-11-15T01:00:00.000Z', matches: null, feedback: '练习反馈：记录已核对。', route: 'R1', aiUsedBefore: false }
  }
  return state
}

const browser = await chromium.launch()
let devServer = null
let harnessUrl = ''
for (const port of [5217, 5218, 5219]) {
  const probe = await fetch(`http://127.0.0.1:${port}/src/components/task/__parity-harness.html`, { signal: AbortSignal.timeout(800) }).then(r => r.ok).catch(() => false)
  if (probe) { harnessUrl = `http://127.0.0.1:${port}`; break }
  try {
    const proc = spawn('npm', ['--prefix', 'portal', 'run', 'dev', '--', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'pipe'], detached: true })
    proc.stderr.on('data', () => {})
    for (let i = 0; i < 60; i += 1) {
      const up = await fetch(`http://127.0.0.1:${port}/src/components/task/__parity-harness.html`, { signal: AbortSignal.timeout(800) }).then(r => r.ok).catch(() => false)
      if (up) { devServer = proc; harnessUrl = `http://127.0.0.1:${port}`; break }
      await new Promise(r => setTimeout(r, 500))
    }
    if (harnessUrl) break
    proc.kill('SIGTERM')
  } catch { /* next port */ }
}
assert.ok(harnessUrl, 'dev server up')

async function open(label) {
  const ctx = await browser.newContext({ viewport: { width: 1536, height: 960 }, reducedMotion: 'reduce' })
  const p = await ctx.newPage()
  const errors = []
  p.on('pageerror', e => errors.push(e.message))
  await p.addInitScript(({ key, value }) => localStorage.setItem(key, JSON.stringify(value)), { key: STORAGE_KEY, value: seed() })
  await p.goto(new URL('#/task/02', `${harnessUrl}/src/components/task/__parity-harness.html`).href, { waitUntil: 'networkidle' })
  await p.waitForFunction(() => window.__legacyRendered === true, null, { timeout: 20000 })
  return { ctx, p, errors }
}

try {
  const old = await open('legacy')
  const fresh = await open('vue')
  await fresh.p.evaluate(() => window.__mountVue())
  await fresh.p.waitForFunction(() => window.__vueMounted === true, null, { timeout: 20000 })
  const norm = h => h.replace(/>\s+</g, '><').replace(/<!---->/g, '').replace(/<!--v-if-->/g, '').replace(/class="([^"]*)"/g, (m, c) => `class="${c.trim().replace(/\s+/g, ' ')}"`).trim()
  const detail = p => p.evaluate(() => document.querySelector('#main-content').innerHTML)
  assert.equal(norm(await detail(fresh.p)), norm(await detail(old.p)), 'initial task 02 DOM parity')

  for (const side of [fresh, old]) await side.p.locator('[data-identity="2"]').click()
  await fresh.p.waitForTimeout(2500)

  let [a, b] = [norm(await detail(fresh.p)), norm(await detail(old.p))]
  if (a !== b) { await fresh.p.waitForTimeout(2500); a = norm(await detail(fresh.p)); b = norm(await detail(old.p)) }
  if (a !== b) { await fs.writeFile(`${out}/debug-vue.html`, a); await fs.writeFile(`${out}/debug-old.html`, b) }
  assert.equal(a, b, 'identity switch DOM parity')
  for (const [name, side] of [['vue', fresh], ['legacy', old]]) {
    const viewer = await side.p.evaluate(() => ({ moleculeId: document.querySelector('#molecule-viewer')?.dataset.moleculeId, detailHasQuercetin: document.querySelector('#identity-detail').innerText.includes('苷元') }))
    console.log(name, JSON.stringify(viewer))
  }
  assert.equal(await fresh.p.locator('.identity-tile.active').getAttribute('data-identity'), '2')
  assert.deepEqual(fresh.errors, [])
  assert.deepEqual(old.errors, [])
  console.log('identity comparison Vue parity pass')
} finally {
  await browser.close()
  if (devServer) { try { process.kill(-devServer.pid, 'SIGTERM') } catch { /* exited */ } }
}
