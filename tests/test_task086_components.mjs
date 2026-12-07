// TASK-086: componentized views must match the legacy /lab/ entry under a rich seeded state.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {freshState, STORAGE_KEY} from '../portal/legacy/student/lab-state.js';
import {assertIndependentLegacyPage, checkIndependentLegacyBaseline, legacyParityOutput, requireIndependentLegacyUrl} from './legacy-parity-baseline.mjs';

const url = process.env.FRONTEND_URL || 'http://127.0.0.1:8789/';
const legacy = requireIndependentLegacyUrl('TASK-086 components parity');
const out = await legacyParityOutput('task086-components');
const browser = await chromium.launch({headless: true, ...(process.env.CHROMIUM_EXECUTABLE ? {executablePath: process.env.CHROMIUM_EXECUTABLE} : {})});
const checks = [], errors = [];
const ok = (name, v) => { assert.ok(v, name); checks.push(name); };
const normalize = html => html
  .replace(/>\s+</g, '><')
  .replace(/class="icon "/g, 'class="icon"')
  .replace(/<!---->/g, '')
  .replace(/<option selected="" value="([^"]*)"/g, '<option value="$1" selected=""')
  .trim();

function seed() {
  const state = freshState();
  const run = state.current;
  run.route = 'R1';
  run.exploration = {step: 4, routeChosen: true, papers: ['R1']};
  run.reason = '双酶体系的供体再生证据最完整，选择它作为规划路线。';
  run.plan = {volume: '1', concentration: '2', temperature: '30', ph: '7', duration: '60', samples: '30,60', control: 'both', hypothesis: '检验 GmSUS 与 UGT 偶联能否生成异槲皮苷', ugtActivity: '50', susActivity: '100', enzymeActivity: ''};
  run.reflection = {conclusion: '完成流程演练，但没有真实观测数据。', limitation: '缺少色谱鉴定与标准曲线。', next: '建立标准曲线并做重复测量。'};
  run.completed = true;
  run.events = [
    {at: '2026-11-15T01:00:00.000Z', action: '核对主线任务', detail: '04 规划路线；自查通过'},
    {at: '2026-11-15T01:05:00.000Z', action: '确认实验方案', detail: 'R1-STD 条件组'},
  ];
  run.learning.entries = {
    '04': {status: 'recorded', note: '选择 R1 是因为双酶供体再生的文献证据最直接。', choice: 'R1', feedback: '', checkedAt: '2026-11-15T01:00:00.000Z', route: 'R1', aiUsedBefore: false, matches: null, eval: null},
  };
  const oldRun = JSON.parse(JSON.stringify(run));
  oldRun.id = 'run-history-1';
  oldRun.route = 'R2';
  oldRun.reason = '水解路线条件温和的历史方案。';
  oldRun.savedAt = '2026-11-10T08:30:00.000Z';
  oldRun.plan = {...run.plan, temperature: '37', ph: '6', ugtActivity: '', susActivity: '', enzymeActivity: '20'};
  oldRun.reflection = {conclusion: '历史练习结论。', limitation: '历史练习局限。', next: '历史练习下一步。'};
  state.records = [oldRun];
  return state;
}

async function openSeeded(target) {
  const ctx = await browser.newContext({viewport: {width: 1536, height: 960}, reducedMotion: 'reduce'});
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  p.on('pageerror', e => errors.push(`${target}: ${e.message}`));
  await p.route('**/api/health', r => r.fulfill({json: {configured: false}}));
  await p.addInitScript(({key, value}) => localStorage.setItem(key, JSON.stringify(value)), {key: STORAGE_KEY, value: seed()});
  await p.goto(new URL('#/records', target).href, {waitUntil: 'networkidle'});
  if (target === legacy) await assertIndependentLegacyPage(p, 'TASK-086 components parity');
  await p.waitForTimeout(250);
  return {ctx, p};
}

try {
  await checkIndependentLegacyBaseline(browser, legacy, 'TASK-086 components parity');
  const fresh = await openSeeded(url);
  const old = await openSeeded(legacy);
  const dom = p => p.evaluate(() => document.querySelector('#main-content').innerHTML);
  ok('records DOM parity (seeded)', normalize(await dom(fresh.p)) === normalize(await dom(old.p)));
  const shotNew = await fresh.p.screenshot({fullPage: true});
  const shotOld = await old.p.screenshot({fullPage: true});
  ok('records screenshot pixel-identical (seeded)', shotNew.equals(shotOld));
  await fs.writeFile(`${out}/records-vue.png`, shotNew);
  await fs.writeFile(`${out}/records-legacy.png`, shotOld);

  // Interaction parity: picking a comparison record updates the table identically.
  for (const side of [fresh, old]) {
    await side.p.locator('#compare-record').selectOption('run-history-1');
    await side.p.waitForTimeout(200);
  }
  ok('records compare interaction parity', normalize(await dom(fresh.p)) === normalize(await dom(old.p)));
  const afterNew = await fresh.p.screenshot({fullPage: true});
  const afterOld = await old.p.screenshot({fullPage: true});
  ok('records compare screenshot identical', afterNew.equals(afterOld));
  ok('page is Vue-rendered', await fresh.p.evaluate(() => !!document.querySelector('#main-content').firstElementChild && !document.querySelector('[data-action="export-json"]').closest('div').id));

  await fresh.ctx.close();
  await old.ctx.close();
  ok('no page errors', errors.length === 0);
  await fs.writeFile(out + '/checks.json', JSON.stringify({checks, errors}, null, 2));
  console.log(JSON.stringify({checks: checks.length, errors, out}));
} finally {
  await browser.close();
}
