// TASK-086: the Vue TaskPage (workbench task view) must match the legacy
// taskView() under the same seeds — DOM (whitespace-normalized), pixel
// screenshots of #main-content, and delegated interaction smoke.
//
// Why the local harness instead of plain FRONTEND_URL: in the current engine
// the full-page task view is unreachable through any live dispatch — render()
// nulls `activeTask` for notebook-100-v1 runs (engine.js:142), practice-100-v1
// workbench renders the upgrade page (engine.js:161), and pageKey() only
// returns 'task' behind those same gates, so pageHost never receives the
// 'task' key from the seam; the only legacy caller of taskView() is the bench
// lesson for practice runs at stages 1-3. The harness
// (portal/src/components/task/__parity-harness.*) boots the REAL engine on the
// REAL legacy shell (document-level submit/input/change delegation live, same
// as /lab/), renders the legacy reference through the REAL taskView(), and
// exposes __mountVue() which replaces #main-content through the REAL
// pageHost.sync('task', payload) — the same call the seam uses — re-applying
// the engine's post-render bindings on both renders. Each scenario opens one
// harness page for the legacy reference and one for the Vue mount with the
// same seed/hash; the only difference is which renderer produced the DOM.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import { freshState, STORAGE_KEY } from '../portal/legacy/student/lab-state.js';

const out = process.env.QA_OUTPUT || '/tmp/flavoglycolab-task-086-task';
await fs.mkdir(out, { recursive: true });
const checks = [], errors = [];
const ok = (name, v) => { assert.ok(v, name); checks.push(name); };
const normalize = html => html
  .replace(/>\s+</g, '><')
  .replace(/class="icon "/g, 'class="icon"')
  .replace(/<!---->/g, '')
  .replace(/<!--v-if-->/g, '')
  .replace(/<option selected="" value="([^"]*)"/g, '<option value="$1" selected=""')
  .trim();

const recorded = (note, evalInfo = null) => ({
  choice: '',
  note,
  status: 'recorded',
  checkedAt: '2026-11-15T01:00:00.000Z',
  matches: null,
  feedback: '练习反馈：记录已核对，证据范围仍需保留边界。',
  route: 'R1',
  aiUsedBefore: false,
  ...(evalInfo ? { eval: evalInfo } : {}),
});

// A practice-100-v1 run parked at stage 4 with every stage 0-3 quest
// admin-recorded, so the seeded state is hydrate-legal and stable.
function seed(scenarioEntries = {}) {
  const state = freshState();
  const run = state.current;
  run.scoringVersion = 'practice-100-v1';
  run.route = 'R1';
  run.routeConfirmed = true;
  run.assemblyConfirmed = true;
  run.planConfirmed = true;
  run.materials = { substrate: 'quercetin', catalyst: 'ugt', donor: 'regeneration' };
  run.plan = { volume: '1', concentration: '2', temperature: '30', ph: '7', duration: '60', samples: '30,60', control: 'both', hypothesis: '检验双酶偶联能否生成异槲皮苷', ugtActivity: '50', susActivity: '100', enzymeActivity: '' };
  run.operation = 'sampled';
  run.stage = 4;
  run.exploration = { step: 3, routeChosen: true, revealed: true, papers: ['R1', 'R2', 'R3'] };
  for (let i = 1; i <= 16; i += 1) {
    const id = String(i).padStart(2, '0');
    run.learning.entries[id] = recorded('admin7');
  }
  Object.assign(run.learning.entries, scenarioEntries);
  return state;
}

const browser = await chromium.launch({ headless: true, ...(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {}) });

// Boot the vite dev server that compiles the harness and the SFC sources.
let devServer = null;
let harnessUrl = '';
async function startDevServer() {
  for (const port of [5213, 5214, 5215, 5216]) {
    const probe = await fetch(`http://127.0.0.1:${port}/src/components/task/__parity-harness.html`, { signal: AbortSignal.timeout(800) }).then(r => r.ok).catch(() => false);
    if (probe) { harnessUrl = `http://127.0.0.1:${port}`; return; }
    try {
      const proc = spawn('npm', ['--prefix', 'portal', 'run', 'dev', '--', '--port', String(port), '--strictPort'], { cwd: new URL('..', import.meta.url).pathname, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
      proc.stderr.on('data', () => {});
      for (let i = 0; i < 60; i += 1) {
        const up = await fetch(`http://127.0.0.1:${port}/src/components/task/__parity-harness.html`, { signal: AbortSignal.timeout(800) }).then(r => r.ok).catch(() => false);
        if (up) { devServer = proc; harnessUrl = `http://127.0.0.1:${port}`; return; }
        await new Promise(r => setTimeout(r, 500));
      }
      proc.kill('SIGTERM');
      try { process.kill(-proc.pid, 'SIGTERM'); } catch { /* already exited */ }
    } catch { /* try next port */ }
  }
  throw new Error('could not start vite dev server for the task parity harness');
}

async function openHarness(value, hash, label) {
  const ctx = await browser.newContext({ viewport: { width: 1536, height: 960 }, reducedMotion: 'reduce' });
  const p = await ctx.newPage();
  p.setDefaultTimeout(20000);
  p.on('pageerror', e => errors.push(`${label}: ${e.message}`));
  await p.addInitScript(({ key, value }) => localStorage.setItem(key, JSON.stringify(value)), { key: STORAGE_KEY, value });
  await p.goto(new URL(`#${hash}`, `${harnessUrl}/src/components/task/__parity-harness.html`).href, { waitUntil: 'networkidle' });
  await p.waitForFunction(() => window.__legacyRendered === true, null, { timeout: 20000 });
  return { ctx, p };
}

const dom = p => p.evaluate(() => document.querySelector('#main-content').innerHTML);
const shot = p => p.locator('#main-content').screenshot();
const sameDom = async (fresh, old, name) => {
  const a = normalize(await dom(fresh.p)), b = normalize(await dom(old.p));
  if (a !== b) {
    await fs.writeFile(`${out}/debug-vue.html`, a);
    await fs.writeFile(`${out}/debug-old.html`, b);
  }
  ok(name, a === b);
};
const sameShot = async (fresh, old, name) => {
  const [a, b] = [await shot(fresh.p), await shot(old.p)];
  ok(name, a.equals(b));
  return a;
};

async function scenario(name, entries, hash) {
  const value = seed(entries);
  const old = await openHarness(value, hash, 'legacy-reference');
  const fresh = await openHarness(value, hash, 'vue-mount');
  await fresh.p.evaluate(() => window.__mountVue());
  await fresh.p.waitForFunction(() => window.__vueMounted === true, null, { timeout: 20000 });
  await sameDom(fresh, old, `${name} DOM parity (seeded)`);
  const image = await sameShot(fresh, old, `${name} screenshot pixel-identical (seeded)`);
  await fs.writeFile(`${out}/${name}-vue.png`, image);
  return { fresh, old };
}

try {
  await startDevServer();

  // 1. Fresh task page: inquiry tool visual, paper digests, pager, empty form.
  {
    const { fresh, old } = await scenario('task17-fresh', {}, '/task/17');
    const commentCount = p => p.evaluate(() => (document.querySelector('#main-content').innerHTML.match(/<!--(?:v-if)?-->/g) || []).length);
    ok('task17 page is Vue-rendered', (await commentCount(fresh.p)) > 0 && (await commentCount(old.p)) === 0);
    ok('task17 data-learning-card marker', await fresh.p.evaluate(() => document.querySelector('#main-content section[data-learning-card="17"]') !== null));
    for (const side of [fresh, old]) await side.p.locator('.narr-pager [data-narr="next"]').click();
    await fresh.p.waitForTimeout(200);
    await old.p.waitForTimeout(200);
    await sameDom(fresh, old, 'task17 pager-next DOM parity');
    await sameShot(fresh, old, 'task17 pager-next screenshot identical');
    for (const side of [fresh, old]) {
      await side.p.locator('[data-example="structure"] [data-evidence-category]').selectOption('paper');
      await side.p.waitForTimeout(150);
    }
    await sameDom(fresh, old, 'task17 evidence-sorter interaction DOM parity');
    await sameShot(fresh, old, 'task17 evidence-sorter screenshot identical');
    await fresh.p.locator('.narr-pager [data-narr="next"]').click();
    const digest = fresh.p.locator('.paper-digest').first();
    await digest.locator('summary').click();
    await fresh.p.route('**/api/paper/**', route => route.fulfill({status: 503, body: ''}));
    const paperButton = digest.locator('[data-open-paper]');
    await paperButton.click();
    await digest.getByText('此入口暂未提供论文 PDF 在线阅读。').waitFor();
    ok('task17 Vue PDF failure is visible', await paperButton.getAttribute('aria-expanded') === 'true');
    await paperButton.click();
    ok('task17 Vue PDF panel closes', await paperButton.getAttribute('aria-expanded') === 'false' && !await digest.locator('.paper-panel').isVisible());
    await fresh.ctx.close();
    await old.ctx.close();
  }

  // 2. Recorded task whose eval failed; editing the note withdraws the panels.
  {
    const entries = {
      '17': recorded('样品编号与文献来源已核对。'),
      '18': recorded('鉴定证据与原文图谱位置已对应。', { state: 'failed', pass: false, missing: [{ point: '补充对照说明' }], guidance: ['回原文核对条件口径'] }),
    };
    const { fresh, old } = await scenario('task18-failed-eval', entries, '/task/18');
    for (const side of [fresh, old]) await side.p.locator('.learning-form textarea[name="note"]').pressSequentially('追加：核对了原文条件口径。');
    await fresh.p.waitForTimeout(200);
    await old.p.waitForTimeout(200);
    await sameDom(fresh, old, 'task18 note-input withdraws panels identically');
    await sameShot(fresh, old, 'task18 note-input screenshot identical');
    await fresh.ctx.close();
    await old.ctx.close();
  }

  // 3. Passed task with eval passed + rubric hits: next-task button appears.
  {
    const entries = {
      '17': recorded('样品编号与文献来源已核对。'),
      '18': recorded('鉴定证据与原文图谱位置已对应。'),
      '19': recorded('分母与单位已核对。', { state: 'passed', pass: true, rubricHits: [{ span: '计算分母明确' }, { id: 'evidence-limit' }] }),
    };
    const { fresh, old } = await scenario('task19-passed-eval', entries, '/task/19');
    await fresh.ctx.close();
    await old.ctx.close();
  }

  // 4. Degraded eval panel (unavailable path).
  {
    const entries = {
      '17': recorded('样品编号与文献来源已核对。'),
      '18': recorded('鉴定证据与原文图谱位置已对应。'),
      '19': recorded('分母与单位已核对。'),
      '20': recorded('回应了第九步的探究问题。', { state: 'degraded', reason: 'timeout' }),
    };
    const { fresh, old } = await scenario('task20-degraded-eval', entries, '/task/20');
    await fresh.ctx.close();
    await old.ctx.close();
  }

  // 5. Blank recorded note + eval passed: inline note + accept-score action;
  //    submitting a filled note re-renders through the engine on both sides.
  {
    const entries = {
      '17': recorded('样品编号与文献来源已核对。'),
      '18': recorded('鉴定证据与原文图谱位置已对应。'),
      '19': recorded('分母与单位已核对。'),
      '20': recorded('', { state: 'passed', pass: true }),
    };
    const { fresh, old } = await scenario('task20-blank-inline-note', entries, '/task/20');
    for (const side of [fresh, old]) {
      await side.p.locator('.learning-form textarea[name="note"]').fill('结合时序数据回应了第九步问题，并写明证据边界。');
      await side.p.locator('.learning-form button[type="submit"]').click();
      await side.p.waitForTimeout(300);
    }
    await sameDom(fresh, old, 'task20 form-submit re-render DOM parity');
    await sameShot(fresh, old, 'task20 form-submit screenshot identical');
    await fresh.ctx.close();
    await old.ctx.close();
  }

  ok('no page errors', errors.length === 0);
  await fs.writeFile(out + '/checks.json', JSON.stringify({ checks, errors }, null, 2));
  console.log(JSON.stringify({ checks: checks.length, errors, out }));
} finally {
  if (devServer) {
    try { process.kill(-devServer.pid, 'SIGTERM'); } catch { devServer.kill('SIGTERM'); }
  }
  await browser.close();
}
