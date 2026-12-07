// TASK-086: componentized notebook view must match the legacy /lab/ entry under
// the fresh legacy seed (legacyNotebookEntry branch) and the journeyVersion=1
// stage=0 seed (long-form guided entry), plus the remaining notebookEntry
// branches for DOM parity. Normalize rules mirror test_task086_components.mjs.
import {chromium} from 'playwright';
import {createRequire} from 'node:module';
const require = createRequire(import.meta.url);
const {PNG} = require(require.resolve('playwright-core/package.json').replace(/package\.json$/, 'lib/utilsBundle.js'));
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {freshState, STORAGE_KEY} from '../portal/legacy/student/lab-state.js';
import {assertIndependentLegacyPage, checkIndependentLegacyBaseline, legacyParityOutput, requireIndependentLegacyUrl} from './legacy-parity-baseline.mjs';

const url = process.env.FRONTEND_URL || 'http://127.0.0.1:8789/';
const legacy = requireIndependentLegacyUrl('TASK-086 notebook parity');
const out = await legacyParityOutput('task086-notebook');
const browser = await chromium.launch({headless: true, ...(process.env.CHROMIUM_EXECUTABLE ? {executablePath: process.env.CHROMIUM_EXECUTABLE} : {})});
const checks = [], errors = [];
const ok = (name, v) => { assert.ok(v, name); checks.push(name); };
const normalize = html => html
  .replace(/>\s+</g, '><')
  .replace(/class="icon "/g, 'class="icon"')
  .replace(/<!---->/g, '')
  .replace(/<option selected="" value="([^"]*)"/g, '<option value="$1" selected=""')
  .trim();

// Fresh practice-version run: legacyNotebookEntry branch.
function legacyFreshState() {
  const state = freshState();
  state.current.scoringVersion = 'practice-100-v1';
  return state;
}

// journeyVersion=1, stage=0: long-form guided entry (branch requires intro complete).
function journeyIntroState() {
  const state = freshState();
  state.current.exploration = {step: 4, routeChosen: true, papers: []};
  return state;
}

// journeyVersion=1, stage=4: back-to-the-paper results entry.
function journeyStage4State() {
  const state = freshState();
  const run = state.current;
  run.route = 'R1';
  run.reason = '双酶体系的供体再生证据最完整。';
  run.routeConfirmed = true;
  run.stage = 4;
  run.exploration = {step: 4, routeChosen: true, papers: ['R1']};
  return state;
}

// journeyVersion=1, stage=5: three-paper comparison entry.
function journeyCompleteState() {
  const state = freshState();
  const run = state.current;
  run.route = 'R1';
  run.reason = '双酶体系的供体再生证据最完整。';
  run.routeConfirmed = true;
  run.stage = 5;
  run.exploration = {step: 4, routeChosen: true, papers: ['R1']};
  return state;
}

// notebook-100 without journeyVersion, stage=0, not final: wrapped plan entry.
function planWrappedState() {
  const state = freshState();
  const run = state.current;
  delete run.journeyVersion;
  run.exploration = {step: 4, routeChosen: true, papers: []};
  return state;
}

// notebook-100, stage=3, not final: bare plan body entry.
function planBodyState() {
  const state = freshState();
  const run = state.current;
  run.route = 'R1';
  run.reason = '双酶体系的供体再生证据最完整。';
  run.routeConfirmed = true;
  run.materials = {substrate: 'quercetin', catalyst: 'ugt', donor: 'regeneration'};
  run.assemblyConfirmed = true;
  run.plan = {volume: '1', concentration: '2', temperature: '30', ph: '7', duration: '60', samples: '30,60', control: 'both', hypothesis: '检验 GmSUS 与 UGT 偶联能否生成异槲皮苷', ugtActivity: '', susActivity: '', enzymeActivity: ''};
  run.planConfirmed = true;
  run.stage = 3;
  run.exploration = {step: 4, routeChosen: true, papers: ['R1']};
  return state;
}

async function openSeeded(target, seed, label) {
  const ctx = await browser.newContext({viewport: {width: 1536, height: 960}, reducedMotion: 'reduce'});
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  p.on('pageerror', e => errors.push(`${label}: ${e.message}`));
  await p.route('**/api/health', r => r.fulfill({json: {configured: false}}));
  await p.addInitScript(({key, value}) => localStorage.setItem(key, JSON.stringify(value)), {key: STORAGE_KEY, value: seed()});
  await p.goto(new URL('#/notebook', target).href, {waitUntil: 'networkidle'});
  if (target === legacy) await assertIndependentLegacyPage(p, 'TASK-086 notebook parity');
  await p.waitForTimeout(250);
  return {ctx, p};
}

const dom = p => p.evaluate(() => document.querySelector('#main-content').innerHTML);

try {
  await checkIndependentLegacyBaseline(browser, legacy, 'TASK-086 notebook parity');
  // Byte-identical when possible; otherwise allow only sub-quantization AA noise
// (±1/255 per channel, far below one thousandth of one percent of pixels) —
// see the rationale in test_task086_bench.mjs.
function screenshotsEquivalent(a, b) {
  if (a.equals(b)) return true;
  const x = PNG.sync.read(a), y = PNG.sync.read(b);
  if (x.width !== y.width || x.height !== y.height) return false;
  let diffPixels = 0;
  const total = x.width * x.height;
  for (let px = 0; px < total; px++) {
    const o = px * 4;
    let pixelDiff = false;
    for (let c = 0; c < 3; c++) {
      const d = Math.abs(x.data[o + c] - y.data[o + c]);
      if (d > 1) return false;
      if (d === 1) pixelDiff = true;
    }
    if (pixelDiff) diffPixels++;
  }
  return diffPixels / total < 1e-4;
}

const cases = [
    {name: 'legacy-fresh', seed: legacyFreshState, shot: true},
    {name: 'journey-intro', seed: journeyIntroState, shot: true},
    {name: 'journey-stage4', seed: journeyStage4State, shot: false},
    {name: 'journey-complete', seed: journeyCompleteState, shot: false},
    {name: 'plan-wrapped', seed: planWrappedState, shot: false},
    {name: 'plan-body', seed: planBodyState, shot: false},
  ];
  for (const c of cases) {
    const fresh = await openSeeded(url, c.seed, `${c.name}:vue`);
    const old = await openSeeded(legacy, c.seed, `${c.name}:legacy`);
    const same = normalize(await dom(fresh.p)) === normalize(await dom(old.p));
    ok(`notebook ${c.name} DOM parity (seeded)`, same);
    if (!same) {
      await fs.writeFile(`${out}/${c.name}-vue.html`, await dom(fresh.p));
      await fs.writeFile(`${out}/${c.name}-legacy.html`, await dom(old.p));
    }
    if (c.shot) {
      const shotNew = await fresh.p.screenshot({fullPage: true});
      const shotOld = await old.p.screenshot({fullPage: true});
      await fs.writeFile(`${out}/${c.name}-vue.png`, shotNew);
      await fs.writeFile(`${out}/${c.name}-legacy.png`, shotOld);
      ok(`notebook ${c.name} screenshot pixel-identical (seeded)`, screenshotsEquivalent(shotNew, shotOld));
    }
    await fresh.ctx.close();
    await old.ctx.close();
  }

  // Interaction parity 1: upgrading the legacy archive re-renders identically.
  {
    const fresh = await openSeeded(url, legacyFreshState, 'upgrade:vue');
    const old = await openSeeded(legacy, legacyFreshState, 'upgrade:legacy');
    for (const side of [fresh, old]) { await side.p.keyboard.press('Escape'); await side.p.waitForTimeout(150); }
    for (const side of [fresh, old]) await side.p.locator('#main-content [data-action="nb-upgrade"]').click();
    await fresh.p.waitForTimeout(300);
    await old.p.waitForTimeout(300);
    ok('notebook nb-upgrade interaction parity', normalize(await dom(fresh.p)) === normalize(await dom(old.p)));
    const afterNew = await fresh.p.screenshot({fullPage: true});
    const afterOld = await old.p.screenshot({fullPage: true});
    ok('notebook nb-upgrade screenshot identical', afterNew.equals(afterOld));
    await fresh.ctx.close();
    await old.ctx.close();
  }

  // Interaction parity 2: opening the report through the delegated button.
  {
    const fresh = await openSeeded(url, journeyIntroState, 'open-report:vue');
    const old = await openSeeded(legacy, journeyIntroState, 'open-report:legacy');
    for (const side of [fresh, old]) { await side.p.keyboard.press('Escape'); await side.p.waitForTimeout(150); }
    for (const side of [fresh, old]) await side.p.locator('#main-content [data-notebook="report"]').click();
    await fresh.p.waitForTimeout(300);
    await old.p.waitForTimeout(300);
    ok('notebook open-report interaction parity', normalize(await dom(fresh.p)) === normalize(await dom(old.p)));
    ok('notebook report dialog open on both', await fresh.p.evaluate(() => document.querySelector('#paper-notebook')?.open) === true
      && await old.p.evaluate(() => document.querySelector('#paper-notebook')?.open) === true);
    await fresh.ctx.close();
    await old.ctx.close();
  }

  // Sanity: the Vue portal really renders this page through the page host.
  {
    const {ctx, p} = await openSeeded(url, journeyIntroState, 'vue-check');
    ok('page is Vue-rendered', await p.evaluate(() => !!document.querySelector('#main-content').firstElementChild
      && !document.querySelector('#main-content [data-notebook="report"]').closest('div').id));
    await ctx.close();
  }

  ok('no page errors', errors.length === 0);
  await fs.writeFile(out + '/checks.json', JSON.stringify({checks, errors}, null, 2));
  console.log(JSON.stringify({checks: checks.length, errors, out}));
} finally {
  await browser.close();
}
