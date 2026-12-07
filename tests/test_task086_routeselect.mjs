// TASK-086: the routeSelect page (stage-0 notebook entry views) must match the legacy /lab/ entry under seeded states.
// --disable-lcd-text keeps headless rasterization of the shared sidebar chrome deterministic across
// the Vue-shell entry (/) and the legacy entry (/lab/); without it Chromium's LCD subpixel AA shows
// run-to-site ±1 noise on one 11×5 corner despite bit-identical DOM and geometry.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {freshState, STORAGE_KEY, selectRoute} from '../portal/legacy/student/lab-state.js';
import {draftLearning, checkLearning} from '../portal/legacy/student/learning-state.js';
import {assertIndependentLegacyPage, checkIndependentLegacyBaseline, legacyParityOutput, requireIndependentLegacyUrl} from './legacy-parity-baseline.mjs';

const url = process.env.FRONTEND_URL || 'http://127.0.0.1:8789/';
const legacy = requireIndependentLegacyUrl('TASK-086 route-select parity');
const out = await legacyParityOutput('task086-routeselect');
const browser = await chromium.launch({headless: true, args: ['--disable-lcd-text'], ...(process.env.CHROMIUM_EXECUTABLE ? {executablePath: process.env.CHROMIUM_EXECUTABLE} : {})});
const checks = [], errors = [];
const ok = (name, v) => { assert.ok(v, name); checks.push(name); };
const normalize = html => html
  .replace(/>\s+</g, '><')
  .replace(/class="icon "/g, 'class="icon"')
  .replace(/<!---->/g, '')
  .replace(/<option selected="" value="([^"]*)"/g, '<option value="$1" selected=""')
  .trim();

const content = JSON.parse(await fs.readFile(new URL('../portal/legacy/student/content/demo-content.json', import.meta.url), 'utf8'));

// 导入完成（step=4）是 #/stage/1 在 notebook-100-v1 下的访问前提；routeChosen 保证 hydrate 保留路线。
function seedIntroDone() {
  const state = freshState();
  state.current.exploration = {step: 4, routeChosen: true, papers: ['R1']};
  return state;
}

function seedRouteChosen() {
  const state = seedIntroDone();
  const run = state.current;
  run.route = 'R1';
  run.reason = '双酶体系的供体再生证据最完整，选择它作为规划路线。';
  run.learning.entries = {
    '04': {status: 'recorded', note: '选择 R1 是因为双酶供体再生的文献证据最直接。', choice: 'R1', feedback: '', checkedAt: '2026-11-15T01:00:00.000Z', route: 'R1', aiUsedBefore: false, matches: null, eval: null},
  };
  return state;
}

// 与 test_quest_state.mjs 的 admin7 用例同一助手链：通行词逐题记录 stage-0 主线（04 前先显式选路）。
function seedMainlineComplete() {
  const state = seedIntroDone();
  const run = state.current;
  for (const item of content.learning.steps.filter(t => t.stage === 0)) {
    if (item.id === '04') selectRoute(run, 'R1');
    draftLearning(run, item.id, 'note', ' admin7 ');
    checkLearning(run, item);
  }
  run.reason = run.learning.entries['04'].note;
  return state;
}

function seedLegacyBranch({final = false} = {}) {
  const state = seedRouteChosen();
  const run = state.current;
  delete run.journeyVersion;
  if (final) run.notebook.finalSubmission = {fingerprint: 'seed-final'};
  return state;
}

async function openSeeded(target, value, hash) {
  const ctx = await browser.newContext({viewport: {width: 1536, height: 960}, reducedMotion: 'reduce'});
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  p.on('pageerror', e => errors.push(`${target}: ${e.message}`));
  await p.route('**/api/health', r => r.fulfill({json: {configured: false}}));
  await p.addInitScript(({key, value}) => localStorage.setItem(key, JSON.stringify(value)), {key: STORAGE_KEY, value});
  await p.goto(new URL(hash, target).href, {waitUntil: 'networkidle'});
  if (target === legacy) await assertIndependentLegacyPage(p, 'TASK-086 route-select parity');
  await p.waitForTimeout(500);
  return {ctx, p};
}

const dom = p => p.evaluate(() => document.querySelector('#main-content').innerHTML);

async function compareScenario(name, seedValue, hash) {
  const fresh = await openSeeded(url, seedValue, hash);
  const old = await openSeeded(legacy, seedValue, hash);
  try {
    ok(`${name} DOM parity`, normalize(await dom(fresh.p)) === normalize(await dom(old.p)));
    const shotNew = await fresh.p.screenshot({fullPage: true});
    const shotOld = await old.p.screenshot({fullPage: true});
    ok(`${name} screenshot pixel-identical`, shotNew.equals(shotOld));
    await fs.writeFile(`${out}/routeselect-vue-${name}.png`, shotNew);
    await fs.writeFile(`${out}/routeselect-legacy-${name}.png`, shotOld);
  } finally {
    await fresh.ctx.close();
    await old.ctx.close();
  }
}

try {
  await checkIndependentLegacyBaseline(browser, legacy, 'TASK-086 route-select parity');
  await compareScenario('intro-done', seedIntroDone(), '#/stage/1');
  await compareScenario('route-chosen', seedRouteChosen(), '#/stage/1');
  // 完成主线的种子：stage-0 四项主线全部以通行词记录后，旧链对该槽位仍渲染 notebookEntry 首实验视图。
  const mainline = seedMainlineComplete();
  await compareScenario('mainline-complete', mainline, '#/stage/1');
  // 同一状态经 #/task/04 进入：notebook-100-v1 下 activeTask 归 null，仍落到 routeSelect 槽位。
  await compareScenario('task-hash', mainline, '#/task/04');
  // journeyVersion 缺失的旧记录：两栏 first-experiment 视图（!final）。
  await compareScenario('legacy-branch', seedLegacyBranch(), '#/stage/1');
  // 旧记录且 final：单栏 nb-entry「完成实验报告」。
  await compareScenario('legacy-final', seedLegacyBranch({final: true}), '#/stage/1');

  // 交互冒烟：打开实验笔记本对话框，两侧一致；关闭后主线 DOM 不变。
  const fresh = await openSeeded(url, seedRouteChosen(), '#/stage/1');
  const old = await openSeeded(legacy, seedRouteChosen(), '#/stage/1');
  try {
    for (const side of [fresh, old]) {
      await side.p.locator('#main-content [data-notebook="report"]').click();
      await side.p.waitForTimeout(400);
    }
    const dialogOpen = p => p.evaluate(() => { const d = document.querySelector('#paper-notebook'); return !!d && d.open; });
    ok('notebook dialog opens on both sides', await dialogOpen(fresh.p) && await dialogOpen(old.p));
    ok('main DOM parity with dialog open', normalize(await dom(fresh.p)) === normalize(await dom(old.p)));
    const shotDlgNew = await fresh.p.screenshot({fullPage: true});
    const shotDlgOld = await old.p.screenshot({fullPage: true});
    ok('screenshot identical with dialog open', shotDlgNew.equals(shotDlgOld));
    for (const side of [fresh, old]) await side.p.locator('#paper-notebook [data-notebook-close]').click();
    await fresh.p.waitForTimeout(200);
    await old.p.waitForTimeout(200);
    ok('notebook dialog closes on both sides', !(await dialogOpen(fresh.p)) && !(await dialogOpen(old.p)));
    ok('main DOM parity after close', normalize(await dom(fresh.p)) === normalize(await dom(old.p)));
    ok('page is Vue-rendered', await fresh.p.evaluate(() => {
      const main = document.querySelector('#main-content');
      return !!main.firstElementChild && main.firstElementChild.classList.contains('task-view') && !main.firstElementChild.closest('div[id]');
    }));
  } finally {
    await fresh.ctx.close();
    await old.ctx.close();
  }

  ok('no page errors', errors.length === 0);
  await fs.writeFile(out + '/checks.json', JSON.stringify({checks, errors}, null, 2));
  console.log(JSON.stringify({checks: checks.length, errors, out}));
} finally {
  await browser.close();
}
